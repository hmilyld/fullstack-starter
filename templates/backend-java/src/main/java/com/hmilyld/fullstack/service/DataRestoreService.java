package com.hmilyld.fullstack.service;

import static com.hmilyld.fullstack.service.DataArchiveSupport.APP_VERSION;
import static com.hmilyld.fullstack.service.DataArchiveSupport.BACKEND_TYPE;
import static com.hmilyld.fullstack.service.DataArchiveSupport.CHECKSUM_NAMES;
import static com.hmilyld.fullstack.service.DataArchiveSupport.ENTRY_NAMES;
import static com.hmilyld.fullstack.service.DataArchiveSupport.FORMAT_VERSION;
import static com.hmilyld.fullstack.service.DataArchiveSupport.SCHEMA_VERSION;
import static com.hmilyld.fullstack.service.DataArchiveSupport.TABLES;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import javax.sql.DataSource;
import net.lingala.zip4j.ZipFile;
import net.lingala.zip4j.model.FileHeader;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/** 完整数据导入：校验归档后在单个事务内恢复。 */
@Service
public class DataRestoreService {

  @Autowired private DataArchiveSupport support;
  @Autowired private DataSource dataSource;
  @Autowired private ObjectMapper objectMapper;
  @Autowired private AppStateService appStateService;

  public void restore(Path archivePath, String password) throws Exception {
    try (ZipFile zipFile = new ZipFile(archivePath.toFile(), password.toCharArray())) {
      validateEntries(zipFile);
      Map<String, Object> manifest = readManifest(zipFile);
      verifyChecksums(zipFile, manifest);
      restoreDatabase(zipFile, manifest);
    } catch (net.lingala.zip4j.exception.ZipException exception) {
      throw new IllegalArgumentException("压缩包密码错误或文件损坏");
    }
  }

  private void restoreDatabase(ZipFile zipFile, Map<String, Object> manifest) throws Exception {
    try (Connection connection = dataSource.getConnection()) {
      connection.setAutoCommit(false);
      try {
        Map<String, List<String>> columns = validateColumns(connection, manifest);
        for (int index = TABLES.size() - 1; index >= 0; index--) {
          String table = TABLES.get(index);
          try (Statement statement = connection.createStatement()) {
            statement.executeUpdate("DELETE FROM \"" + table + "\"");
            try {
              statement.executeUpdate("DELETE FROM sqlite_sequence WHERE name = '" + table + "'");
            } catch (Exception ignored) {
              // Tables without AUTOINCREMENT do not exist in sqlite_sequence.
            }
          }
        }

        for (String table : TABLES) {
          restoreTable(connection, zipFile, manifest, table, columns.get(table));
        }

        try (Statement statement = connection.createStatement();
            ResultSet result =
                statement.executeQuery(
                    "SELECT users.id FROM users "
                        + "JOIN roles ON roles.id = users.role_id "
                        + "WHERE users.role_id = 'admin' AND roles.id = 'admin' "
                        + "AND users.password_hash LIKE '$2%' LIMIT 1")) {
          if (!result.next()) throw new IllegalArgumentException("导入包中缺少有效管理员账号");
        }

        try (PreparedStatement statement =
            connection.prepareStatement(
                "UPDATE app_state SET session_epoch = ?, menu_layout_version = 1 WHERE id = 1")) {
          statement.setString(1, appStateService.newEpoch());
          if (statement.executeUpdate() != 1) throw new IllegalStateException("更新应用状态失败");
        }
        connection.commit();
      } catch (Exception exception) {
        connection.rollback();
        throw exception;
      }
    }
  }

  @SuppressWarnings("unchecked")
  private Map<String, Object> readManifest(ZipFile zipFile) throws Exception {
    FileHeader header = zipFile.getFileHeader("manifest.json");
    try (InputStream input = zipFile.getInputStream(header)) {
      return objectMapper.readValue(input, new TypeReference<Map<String, Object>>() {});
    }
  }

  @SuppressWarnings("unchecked")
  private void validateManifest(Map<String, Object> manifest) {
    if (!Integer.valueOf(FORMAT_VERSION).equals(manifest.get("formatVersion"))) {
      throw new IllegalArgumentException("导出格式版本不兼容");
    }
    if (!Integer.valueOf(SCHEMA_VERSION).equals(manifest.get("schemaVersion"))) {
      throw new IllegalArgumentException("数据库结构版本不兼容");
    }
    if (!APP_VERSION.equals(manifest.get("appVersion"))) {
      throw new IllegalArgumentException("应用版本不兼容");
    }
    if (!BACKEND_TYPE.equals(manifest.get("backendType"))) {
      throw new IllegalArgumentException("导出文件来自其他后端实现");
    }
    Object tables = manifest.get("tables");
    if (!(tables instanceof Map<?, ?> tableMap)
        || !new HashSet<>(tableMap.keySet()).equals(new HashSet<>(TABLES))) {
      throw new IllegalArgumentException("数据表清单不完整");
    }
  }

  @SuppressWarnings("unchecked")
  private void verifyChecksums(ZipFile zipFile, Map<String, Object> manifest) throws Exception {
    validateManifest(manifest);
    Map<String, String> declared =
        objectMapper.convertValue(manifest.get("checksums"), new TypeReference<>() {});
    if (!declared.keySet().equals(CHECKSUM_NAMES)) {
      throw new IllegalArgumentException("校验和文件不完整");
    }
    for (String name : ENTRY_NAMES) {
      if ("checksums.sha256".equals(name) || "manifest.json".equals(name)) continue;
      String actual =
          support.sha256Limited(
              zipFile.getInputStream(zipFile.getFileHeader(name)), support.maxImportSizeBytes());
      if (!actual.equals(declared.get(name))) {
        throw new IllegalArgumentException("文件校验失败: " + name);
      }
    }
    String manifestChecksum = readChecksumFile(zipFile).get("manifest.json");
    String actualManifestChecksum =
        support.sha256(zipFile.getInputStream(zipFile.getFileHeader("manifest.json")));
    if (!actualManifestChecksum.equals(manifestChecksum)) {
      throw new IllegalArgumentException("文件校验失败: manifest.json");
    }
  }

  private Map<String, String> readChecksumFile(ZipFile zipFile) throws Exception {
    Map<String, String> checksums = new LinkedHashMap<>();
    try (BufferedReader reader =
        new BufferedReader(
            new InputStreamReader(
                zipFile.getInputStream(zipFile.getFileHeader("checksums.sha256")),
                StandardCharsets.UTF_8))) {
      String line;
      while ((line = reader.readLine()) != null) {
        if (line.isBlank()) continue;
        String[] parts = line.split("  ", 2);
        if (parts.length == 2) checksums.put(parts[1], parts[0]);
      }
    }
    return checksums;
  }

  private Map<String, List<String>> validateColumns(
      Connection connection, Map<String, Object> manifest) throws Exception {
    Map<String, List<String>> result = new LinkedHashMap<>();
    @SuppressWarnings("unchecked")
    Map<String, Object> tables = (Map<String, Object>) manifest.get("tables");
    for (String table : TABLES) {
      List<String> current = support.tableColumns(connection, table);
      @SuppressWarnings("unchecked")
      Map<String, Object> tableInfo = (Map<String, Object>) tables.get(table);
      @SuppressWarnings("unchecked")
      List<String> exported = (List<String>) tableInfo.get("columns");
      if (!current.equals(exported)) throw new IllegalArgumentException("数据表结构不一致: " + table);
      for (String column : current) {
        if (!column.matches("[A-Za-z_][A-Za-z0-9_]*")) {
          throw new IllegalArgumentException("数据表列名非法: " + table);
        }
      }
      result.put(table, current);
    }
    return result;
  }

  private void restoreTable(
      Connection connection,
      ZipFile zipFile,
      Map<String, Object> manifest,
      String table,
      List<String> columns)
      throws Exception {
    @SuppressWarnings("unchecked")
    Map<String, Object> tables = (Map<String, Object>) manifest.get("tables");
    @SuppressWarnings("unchecked")
    Map<String, Object> tableInfo = (Map<String, Object>) tables.get(table);
    String entry = (String) tableInfo.get("entry");
    long expectedRows = ((Number) tableInfo.get("rows")).longValue();

    String insertSql =
        "INSERT INTO \""
            + table
            + "\" ("
            + columns.stream()
                .map(column -> "\"" + column + "\"")
                .reduce((a, b) -> a + "," + b)
                .orElse("")
            + ") VALUES ("
            + columns.stream().map(column -> "?").reduce((a, b) -> a + "," + b).orElse("")
            + ")";

    long count = 0;
    try (BufferedReader reader =
            new BufferedReader(
                new InputStreamReader(
                    zipFile.getInputStream(zipFile.getFileHeader(entry)), StandardCharsets.UTF_8));
        PreparedStatement statement = connection.prepareStatement(insertSql)) {
      String line;
      int batch = 0;
      while ((line = reader.readLine()) != null) {
        if (line.isBlank()) continue;
        Map<String, Object> row =
            objectMapper.readValue(line, new TypeReference<Map<String, Object>>() {});
        if (!row.keySet().equals(new HashSet<>(columns))) {
          throw new IllegalArgumentException("数据字段不一致: " + table);
        }
        for (int index = 0; index < columns.size(); index++) {
          statement.setObject(index + 1, row.get(columns.get(index)));
        }
        statement.addBatch();
        count++;
        batch++;
        if (batch >= 1000) {
          statement.executeBatch();
          batch = 0;
        }
      }
      if (batch > 0) statement.executeBatch();
    }
    if (count != expectedRows) throw new IllegalArgumentException("数据行数不一致: " + table);
  }

  private void validateEntries(ZipFile zipFile) throws Exception {
    List<FileHeader> headers = zipFile.getFileHeaders();
    Set<String> names = new HashSet<>();
    long totalUncompressed = 0;
    for (FileHeader header : headers) {
      if (header.isDirectory()) continue;
      if (!names.add(header.getFileName())) throw new IllegalArgumentException("压缩包包含重复文件");
      totalUncompressed += header.getUncompressedSize();
    }
    if (!names.equals(ENTRY_NAMES)) {
      throw new IllegalArgumentException("压缩包结构不完整或包含未知文件");
    }
    if (totalUncompressed > support.maxImportSizeBytes() * 10) {
      throw new IllegalArgumentException("压缩包解压后超过允许大小");
    }
  }
}
