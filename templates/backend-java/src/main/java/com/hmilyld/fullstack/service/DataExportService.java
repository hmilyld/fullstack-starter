package com.hmilyld.fullstack.service;

import static com.hmilyld.fullstack.service.DataArchiveSupport.APP_VERSION;
import static com.hmilyld.fullstack.service.DataArchiveSupport.BACKEND_TYPE;
import static com.hmilyld.fullstack.service.DataArchiveSupport.FORMAT_VERSION;
import static com.hmilyld.fullstack.service.DataArchiveSupport.SCHEMA_VERSION;
import static com.hmilyld.fullstack.service.DataArchiveSupport.TABLES;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import java.io.BufferedWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.Statement;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.sql.DataSource;
import net.lingala.zip4j.ZipFile;
import net.lingala.zip4j.model.ZipParameters;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/** 完整数据导出：SQLite 快照 + 加密 ZIP。 */
@Service
public class DataExportService {

  @Autowired private DataArchiveSupport support;
  @Autowired private DataSource dataSource;
  @Autowired private ObjectMapper objectMapper;

  private ObjectMapper dataObjectMapper;

  @PostConstruct
  public void initDataMapper() {
    dataObjectMapper = objectMapper.copy();
    dataObjectMapper.setSerializationInclusion(JsonInclude.Include.ALWAYS);
  }

  public record ExportResult(Path path, String password) {}

  public ExportResult createExport() throws Exception {
    Path dir = support.prepareTempDir();
    String stamp = Instant.now().toString().replace(":", "").replace("-", "");
    Path workDir = dir.resolve("export-" + UUID.randomUUID());
    Files.createDirectories(workDir);
    Path archivePath = dir.resolve("fullstack-export-" + stamp + ".zip");
    String password = support.randomPassword();

    Path snapshotPath = dir.resolve("snapshot-" + UUID.randomUUID() + ".db");
    Map<String, String> checksums = new LinkedHashMap<>();
    Map<String, Object> manifestTables = new LinkedHashMap<>();
    Path schemaFile = workDir.resolve("schema.sql");
    try (Connection connection = openSnapshot(snapshotPath)) {
      String schemaSql = readSchema(connection);
      Files.writeString(schemaFile, schemaSql + System.lineSeparator(), StandardCharsets.UTF_8);
      checksums.put("schema.sql", support.sha256(schemaFile));

      for (String table : TABLES) {
        Path tableFile = workDir.resolve(table + ".jsonl");
        Map<String, Object> tableInfo = writeTable(connection, table, tableFile);
        manifestTables.put(table, tableInfo);
        checksums.put("data/" + table + ".jsonl", support.sha256(tableFile));
      }
    } finally {
      Files.deleteIfExists(snapshotPath);
    }

    Map<String, Object> manifest = new LinkedHashMap<>();
    manifest.put("formatVersion", FORMAT_VERSION);
    manifest.put("schemaVersion", SCHEMA_VERSION);
    manifest.put("appVersion", APP_VERSION);
    manifest.put("backendType", BACKEND_TYPE);
    manifest.put("exportedAt", Instant.now().toString());
    manifest.put("tables", manifestTables);
    manifest.put("checksums", checksums);
    Path manifestFile = workDir.resolve("manifest.json");
    objectMapper.writerWithDefaultPrettyPrinter().writeValue(manifestFile.toFile(), manifest);

    StringBuilder checksumText = new StringBuilder();
    checksumText.append(checksums.get("schema.sql")).append("  schema.sql\n");
    for (String table : TABLES) {
      String entry = "data/" + table + ".jsonl";
      checksumText.append(checksums.get(entry)).append("  ").append(entry).append('\n');
    }
    checksumText.append(support.sha256(manifestFile)).append("  manifest.json\n");
    Path checksumFile = workDir.resolve("checksums.sha256");
    Files.writeString(checksumFile, checksumText, StandardCharsets.UTF_8);

    ZipParameters parameters = support.encryptedParameters();
    parameters.setFileNameInZip("schema.sql");
    try (ZipFile zipFile = new ZipFile(archivePath.toFile(), password.toCharArray())) {
      zipFile.addFile(schemaFile.toFile(), parameters);
      for (String table : TABLES) {
        parameters.setFileNameInZip("data/" + table + ".jsonl");
        zipFile.addFile(workDir.resolve(table + ".jsonl").toFile(), parameters);
      }
      parameters.setFileNameInZip("manifest.json");
      zipFile.addFile(manifestFile.toFile(), parameters);
      parameters.setFileNameInZip("checksums.sha256");
      zipFile.addFile(checksumFile.toFile(), parameters);
    }

    support.deleteRecursively(workDir);
    return new ExportResult(archivePath, password);
  }

  private Map<String, Object> writeTable(Connection connection, String table, Path output)
      throws Exception {
    Map<String, Object> info = new LinkedHashMap<>();
    long count = 0;
    List<String> columns = new ArrayList<>();
    try (Statement statement = connection.createStatement();
        ResultSet result = statement.executeQuery("SELECT * FROM \"" + table + "\"")) {
      ResultSetMetaData metadata = result.getMetaData();
      for (int index = 1; index <= metadata.getColumnCount(); index++) {
        columns.add(metadata.getColumnName(index));
      }
      try (BufferedWriter writer = Files.newBufferedWriter(output, StandardCharsets.UTF_8)) {
        while (result.next()) {
          Map<String, Object> row = new LinkedHashMap<>();
          for (String column : columns) row.put(column, result.getObject(column));
          writer.write(dataObjectMapper.writeValueAsString(row));
          writer.newLine();
          count++;
        }
      }
    }
    info.put("entry", "data/" + table + ".jsonl");
    info.put("rows", count);
    info.put("columns", columns);
    return info;
  }

  private String readSchema(Connection connection) throws Exception {
    String placeholders = String.join(",", java.util.Collections.nCopies(TABLES.size(), "?"));
    String sql =
        "SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name IN ("
            + placeholders
            + ") ORDER BY name";
    StringBuilder result = new StringBuilder();
    try (PreparedStatement statement = connection.prepareStatement(sql)) {
      for (int index = 0; index < TABLES.size(); index++)
        statement.setString(index + 1, TABLES.get(index));
      try (ResultSet rows = statement.executeQuery()) {
        while (rows.next()) {
          result
              .append("-- ")
              .append(rows.getString("name"))
              .append('\n')
              .append(rows.getString("sql"))
              .append(";\n\n");
        }
      }
    }
    return result.toString();
  }

  // Read from a consistent snapshot so concurrent writes are not blocked during export.
  private Connection openSnapshot(Path snapshot) throws Exception {
    Files.deleteIfExists(snapshot);
    String target = snapshot.toAbsolutePath().toString().replace("'", "''");
    try (Connection source = dataSource.getConnection();
        Statement statement = source.createStatement()) {
      statement.execute("VACUUM INTO '" + target + "'");
    }
    return DriverManager.getConnection("jdbc:sqlite:" + snapshot.toAbsolutePath());
  }
}
