package com.hmilyld.fullstack.service;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/** 数据管理对外入口，委托给导出/恢复服务与归档工具。 */
@Service
public class DataManagementService {

  @Autowired private DataExportService exportService;
  @Autowired private DataRestoreService restoreService;
  @Autowired private DataArchiveSupport support;

  public DataExportService.ExportResult createExport() throws Exception {
    return exportService.createExport();
  }

  public void restore(Path archivePath, String password) throws Exception {
    restoreService.restore(archivePath, password);
  }

  public Path writeUpload(InputStream input, long size) throws IOException {
    return support.writeUpload(input, size);
  }

  public void clearStaleFiles() {
    support.clearStaleFiles();
  }
}
