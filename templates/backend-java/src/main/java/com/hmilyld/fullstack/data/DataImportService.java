package com.hmilyld.fullstack.data;

import com.hmilyld.fullstack.common.InvalidOperationException;
import com.hmilyld.fullstack.common.NotFoundException;
import com.hmilyld.fullstack.common.i18n.MessageResolver;
import com.hmilyld.fullstack.dto.DataImportJobResponse;
import com.hmilyld.fullstack.dto.DataImportStatusResponse;
import com.hmilyld.fullstack.service.DataManagementService;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** 完整导入的任务编排：落盘、后台执行、状态映射。控制器只做 HTTP 映射。 */
@Service
public class DataImportService {

  @Autowired private DataOperationState operationState;
  @Autowired private DataImportExecutor importExecutor;
  @Autowired private DataManagementService dataManagementService;
  @Autowired private MessageResolver messageResolver;

  @EventListener(ApplicationReadyEvent.class)
  public void cleanupStaleFiles() {
    dataManagementService.clearStaleFiles();
  }

  public DataImportJobResponse submit(long ownerId, MultipartFile file, String password)
      throws Exception {
    DataOperationState.ImportJob job = operationState.beginJob(ownerId);
    if (job == null) {
      throw new InvalidOperationException("数据操作正在进行，请稍后重试");
    }

    Path upload;
    try {
      upload = dataManagementService.writeUpload(file.getInputStream(), file.getSize());
    } catch (Exception exception) {
      operationState.finishJob(job, "failed", messageOr(exception, "导入文件写入失败"));
      throw exception;
    }

    importExecutor.submit(
        () -> {
          job.markRunning();
          try {
            dataManagementService.restore(upload, password);
            operationState.finishJob(job, "success", "导入完成，请重新登录");
          } catch (Exception exception) {
            operationState.finishJob(job, "failed", messageOr(exception, "导入失败"));
          } finally {
            try {
              Files.deleteIfExists(upload);
            } catch (Exception ignored) {
              // Stale temporary files are cleaned on the next startup.
            }
          }
        });

    return new DataImportJobResponse(job.id(), job.token(), job.status());
  }

  public DataImportStatusResponse status(String jobId, String jobToken) {
    DataOperationState.ImportJob job = operationState.getJob(jobId, jobToken);
    if (job == null) throw new NotFoundException("导入任务不存在");
    return new DataImportStatusResponse(
        job.id(), job.status(), messageResolver.localize(job.message()), job.progress());
  }

  private String messageOr(Exception exception, String fallback) {
    String message = exception.getMessage();
    return message == null || message.isBlank() ? fallback : message;
  }
}
