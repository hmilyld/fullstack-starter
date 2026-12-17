package com.hmilyld.fullstack.service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import net.lingala.zip4j.model.ZipParameters;
import net.lingala.zip4j.model.enums.AesKeyStrength;
import net.lingala.zip4j.model.enums.CompressionMethod;
import net.lingala.zip4j.model.enums.EncryptionMethod;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** 完整数据导入/导出的共享常量、临时目录与哈希工具。 */
@Component
public class DataArchiveSupport {

  public static final int FORMAT_VERSION = 1;
  public static final int SCHEMA_VERSION = 2;
  public static final String APP_VERSION = "2.1.0";
  public static final String BACKEND_TYPE = "java";

  public static final List<String> TABLES =
      List.of(
          "menu_groups",
          "permissions",
          "menu_items",
          "roles",
          "role_permissions",
          "users",
          "system_config",
          "ai_models",
          "ai_model_presets",
          "audit_logs");
  public static final Set<String> ENTRY_NAMES;
  public static final Set<String> CHECKSUM_NAMES;

  static {
    Set<String> entries = new HashSet<>();
    entries.add("manifest.json");
    entries.add("schema.sql");
    entries.add("checksums.sha256");
    for (String table : TABLES) entries.add("data/" + table + ".jsonl");
    ENTRY_NAMES = Set.copyOf(entries);
    Set<String> checksumEntries = new HashSet<>(entries);
    checksumEntries.remove("checksums.sha256");
    checksumEntries.remove("manifest.json");
    CHECKSUM_NAMES = Set.copyOf(checksumEntries);
  }

  @Value("${app.data.tmp-dir:./data/tmp}")
  private String tempDir;

  @Value("${app.data.max-import-size-bytes:1073741824}")
  private long maxImportSizeBytes;

  private final SecureRandom secureRandom = new SecureRandom();

  public long maxImportSizeBytes() {
    return maxImportSizeBytes;
  }

  public ZipParameters encryptedParameters() {
    ZipParameters parameters = new ZipParameters();
    parameters.setCompressionMethod(CompressionMethod.DEFLATE);
    parameters.setEncryptFiles(true);
    parameters.setEncryptionMethod(EncryptionMethod.AES);
    parameters.setAesKeyStrength(AesKeyStrength.KEY_STRENGTH_256);
    return parameters;
  }

  public Path prepareTempDir() throws IOException {
    Path path = Path.of(tempDir);
    Files.createDirectories(path);
    return path;
  }

  public Path writeUpload(InputStream input, long size) throws IOException {
    if (size > maxImportSizeBytes) throw new IllegalArgumentException("导入文件超过允许大小");
    Path path = prepareTempDir().resolve("upload-" + UUID.randomUUID() + ".zip");
    Files.copy(input, path);
    if (Files.size(path) > maxImportSizeBytes) {
      Files.deleteIfExists(path);
      throw new IllegalArgumentException("导入文件超过允许大小");
    }
    return path;
  }

  public void clearStaleFiles() {
    Path directory = Path.of(tempDir);
    if (!Files.isDirectory(directory)) return;
    try (var stream = Files.list(directory)) {
      stream
          .filter(
              path ->
                  path.getFileName().toString().startsWith("upload-")
                      || path.getFileName().toString().startsWith("export-")
                      || path.getFileName().toString().startsWith("fullstack-export-"))
          .forEach(
              path -> {
                try {
                  deleteRecursively(path);
                } catch (IOException ignored) {
                  // Stale files can be removed manually.
                }
              });
    } catch (IOException ignored) {
      // Startup should not fail because temp cleanup failed.
    }
  }

  public String randomPassword() {
    String alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*";
    StringBuilder password = new StringBuilder();
    for (int index = 0; index < 24; index++) {
      password.append(alphabet.charAt(secureRandom.nextInt(alphabet.length())));
    }
    return password.toString();
  }

  public String sha256(Path path) throws Exception {
    try (InputStream input = Files.newInputStream(path)) {
      return sha256(input);
    }
  }

  public String sha256(InputStream input) throws Exception {
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    try (input) {
      byte[] buffer = new byte[1024 * 1024];
      int read;
      while ((read = input.read(buffer)) != -1) digest.update(buffer, 0, read);
    }
    return java.util.HexFormat.of().formatHex(digest.digest());
  }

  public String sha256Limited(InputStream input, long limit) throws Exception {
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    long total = 0;
    try (input) {
      byte[] buffer = new byte[1024 * 1024];
      int read;
      while ((read = input.read(buffer)) != -1) {
        total += read;
        if (total > limit) throw new IllegalArgumentException("压缩包解压后超过允许大小");
        digest.update(buffer, 0, read);
      }
    }
    return java.util.HexFormat.of().formatHex(digest.digest());
  }

  public List<String> tableColumns(Connection connection, String table) throws Exception {
    List<String> result = new ArrayList<>();
    try (Statement statement = connection.createStatement();
        ResultSet rows = statement.executeQuery("PRAGMA table_info(\"" + table + "\")")) {
      while (rows.next()) result.add(rows.getString("name"));
    }
    return result;
  }

  public void deleteRecursively(Path path) throws IOException {
    if (path == null || !Files.exists(path)) return;
    if (Files.isDirectory(path)) {
      try (var stream = Files.list(path)) {
        for (Path child : stream.toList()) deleteRecursively(child);
      }
    }
    Files.deleteIfExists(path);
  }
}
