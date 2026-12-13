package com.hmilyld.fullstack.controller;

import cn.dev33.satoken.annotation.SaCheckPermission;
import cn.dev33.satoken.stp.StpUtil;
import com.hmilyld.fullstack.common.ApiResponse;
import com.hmilyld.fullstack.common.InvalidOperationException;
import com.hmilyld.fullstack.common.NotFoundException;
import com.hmilyld.fullstack.common.i18n.MessageResolver;
import com.hmilyld.fullstack.data.DataImportExecutor;
import com.hmilyld.fullstack.data.DataOperationState;
import com.hmilyld.fullstack.dto.DataImportJobResponse;
import com.hmilyld.fullstack.dto.DataImportStatusResponse;
import com.hmilyld.fullstack.service.DataManagementService;
import jakarta.annotation.PostConstruct;
import java.nio.file.Files;
import java.nio.file.Path;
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
  @Autowired private DataOperationState operationState;
  @Autowired private DataImportExecutor importExecutor;
  @Autowired private MessageResolver messageResolver;

  @PostConstruct
  public void cleanupStaleFiles() {
    dataManagementService.clearStaleFiles();
  }

  @PostMapping("/export")
  @SaCheckPermission("data_management.export")
  public ResponseEntity<FileSystemResource> exportData() throws Exception {
    var result = dataManagementService.createExport();
    java.util.concurrent.CompletableFuture.delayedExecutor(1, java.util.concurrent.TimeUnit.HOURS)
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
    DataOperationState.ImportJob job = operationState.beginJob(ownerId);
    if (job == null) {
      throw new InvalidOperationException("数据操作正在进行，请稍后重试");
    }
    Path upload;
    try {
      upload = dataManagementService.writeUpload(file.getInputStream(), file.getSize());
    } catch (Exception exception) {
      operationState.finishJob(
          job,
          "failed",
          exception.getMessage() == null || exception.getMessage().isBlank()
              ? "导入文件写入失败"
              : exception.getMessage());
      throw exception;
    }

    importExecutor.submit(
        () -> {
          job.markRunning();
          try {
            dataManagementService.restore(upload, password);
            operationState.finishJob(job, "success", "导入完成，请重新登录");
          } catch (Exception exception) {
            String message =
                exception.getMessage() == null || exception.getMessage().isBlank()
                    ? "导入失败"
                    : exception.getMessage();
            operationState.finishJob(job, "failed", message);
          } finally {
            try {
              Files.deleteIfExists(upload);
            } catch (Exception ignored) {
              // Stale temporary files are cleaned on the next startup.
            }
          }
        });

    return ApiResponse.success(new DataImportJobResponse(job.id(), job.token(), job.status()));
  }

  @GetMapping("/import/{jobId}")
  public ApiResponse<DataImportStatusResponse> importStatus(
      @PathVariable String jobId, @RequestHeader("X-Import-Job-Token") String jobToken) {
    DataOperationState.ImportJob job = operationState.getJob(jobId, jobToken);
    if (job == null) throw new NotFoundException("导入任务不存在");
    return ApiResponse.success(
        new DataImportStatusResponse(
            job.id(), job.status(), messageResolver.localize(job.message()), job.progress()));
  }
}
