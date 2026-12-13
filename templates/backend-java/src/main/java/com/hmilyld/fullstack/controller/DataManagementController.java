package com.hmilyld.fullstack.controller;

import cn.dev33.satoken.annotation.SaCheckPermission;
import cn.dev33.satoken.stp.StpUtil;
import com.hmilyld.fullstack.common.ApiResponse;
import com.hmilyld.fullstack.data.DataImportService;
import com.hmilyld.fullstack.dto.DataImportJobResponse;
import com.hmilyld.fullstack.dto.DataImportStatusResponse;
import com.hmilyld.fullstack.service.DataManagementService;
import java.nio.file.Files;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/data")
public class DataManagementController {

  @Autowired private DataManagementService dataManagementService;
  @Autowired private DataImportService dataImportService;

  @PostMapping("/export")
  @SaCheckPermission("data_management.export")
  public ResponseEntity<FileSystemResource> exportData() throws Exception {
    var result = dataManagementService.createExport();
    CompletableFuture.delayedExecutor(1, TimeUnit.HOURS)
        .execute(
            () -> {
              try {
                Files.deleteIfExists(result.path());
              } catch (Exception ignored) {
                // Stale temporary files are cleaned on the next startup.
              }
            });
    return ResponseEntity.ok()
        .header(
            HttpHeaders.CONTENT_DISPOSITION,
            "attachment; filename=\"" + result.path().getFileName() + "\"")
        .header("X-Export-Password", result.password())
        .header(HttpHeaders.CACHE_CONTROL, "no-store")
        .contentType(MediaType.parseMediaType("application/zip"))
        .body(new FileSystemResource(result.path()));
  }

  @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @ResponseStatus(org.springframework.http.HttpStatus.ACCEPTED)
  @SaCheckPermission("data_management.import")
  public ApiResponse<DataImportJobResponse> importData(
      @RequestPart("file") MultipartFile file, @RequestParam("password") String password)
      throws Exception {
    Long ownerId = Long.parseLong(StpUtil.getLoginId().toString());
    return ApiResponse.success(dataImportService.submit(ownerId, file, password));
  }

  @GetMapping("/import/{jobId}")
  public ApiResponse<DataImportStatusResponse> importStatus(
      @PathVariable String jobId, @RequestHeader("X-Import-Job-Token") String jobToken) {
    return ApiResponse.success(dataImportService.status(jobId, jobToken));
  }
}
