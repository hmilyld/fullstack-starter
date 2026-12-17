package com.hmilyld.fullstack.service;

import com.hmilyld.fullstack.common.ApiResponse;
import com.hmilyld.fullstack.common.AuditEvent;
import com.hmilyld.fullstack.common.PageResult;
import com.hmilyld.fullstack.dto.AuditLogResponse;
import com.hmilyld.fullstack.entity.AuditLog;
import com.hmilyld.fullstack.entity.User;
import com.hmilyld.fullstack.repository.AuditLogRepository;
import com.hmilyld.fullstack.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** 审计日志领域。 */
@Service
public class AuditLogService {

  private static final Logger log = LoggerFactory.getLogger(AuditLogService.class);

  @Autowired private AuditLogRepository auditLogRepository;
  @Autowired private UserRepository userRepository;
  @Autowired private ApplicationEventPublisher eventPublisher;

  /**
   * 记录一条审计日志。
   *
   * <p>只发布事件：有业务事务时在提交后写入（{@link #onAuditRecorded}），没有事务时立即写入。 这样审计失败不会把业务事务标记成 rollback-only，也不需要
   * REQUIRES_NEW 的第二个写连接。
   */
  public void record(
      Long userId, String username, String action, String ip, String status, String detail) {
    eventPublisher.publishEvent(
        new AuditEvent(
            userId,
            username != null ? username : "",
            action,
            ip != null ? ip : "",
            status != null ? status : "success",
            detail != null ? detail : ""));
  }

  /** 事务提交后落库；无事务的调用（如拦截器）立即执行。 */
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
  public void onAuditRecorded(AuditEvent event) {
    persist(event);
  }

  /** 事务回滚时，失败审计（如注册被拒）等不到提交，补录在这里，避免丢失。 */
  @TransactionalEventListener(phase = TransactionPhase.AFTER_ROLLBACK)
  public void onAuditRolledBack(AuditEvent event) {
    if ("fail".equals(event.status())) {
      persist(event);
    }
  }

  private void persist(AuditEvent event) {
    try {
      AuditLog entry = new AuditLog();
      entry.setUserId(event.userId());
      entry.setUsername(event.username());
      entry.setAction(event.action());
      entry.setIp(event.ip());
      entry.setStatus(event.status());
      entry.setDetail(event.detail());
      entry.setCreatedAt(LocalDateTime.now());
      auditLogRepository.save(entry);
    } catch (Exception exception) {
      // 审计失败不应影响主流程，但必须留下线索
      log.warn("写入审计日志失败: action={} user={}", event.action(), event.userId(), exception);
    }
  }

  @Transactional(readOnly = true)
  public ApiResponse<PageResult<AuditLogResponse>> getLogs(
      Long userId,
      String status,
      String action,
      LocalDateTime startTime,
      LocalDateTime endTime,
      int page,
      int pageSize) {
    page = Math.max(1, page);
    pageSize = Math.min(100, Math.max(1, pageSize));

    Page<AuditLog> logPage =
        auditLogRepository.search(
            userId,
            status != null ? status : "",
            action != null ? action : "",
            startTime,
            endTime,
            PageRequest.of(page - 1, pageSize, Sort.by("createdAt").descending()));

    List<AuditLog> items = logPage.getContent();
    // 关联 users 表补全操作者用户名（查询不到时前端显示"未知"）
    Set<Long> userIds =
        items.stream()
            .map(AuditLog::getUserId)
            .filter(java.util.Objects::nonNull)
            .collect(Collectors.toSet());
    Map<Long, String> usernameMap = new HashMap<>();
    if (!userIds.isEmpty()) {
      for (User u : userRepository.findByIdIn(userIds)) {
        usernameMap.put(u.getId(), u.getUsername());
      }
    }

    List<AuditLogResponse> list = items.stream().map(log -> toResponse(log, usernameMap)).toList();
    return ApiResponse.success(new PageResult<>(list, logPage.getTotalElements(), page, pageSize));
  }

  private AuditLogResponse toResponse(AuditLog log, Map<Long, String> usernameMap) {
    String username =
        log.getUsername() != null && !log.getUsername().isEmpty()
            ? log.getUsername()
            : (log.getUserId() != null ? usernameMap.getOrDefault(log.getUserId(), "") : "");
    return new AuditLogResponse(
        String.valueOf(log.getId()),
        log.getUserId() != null ? String.valueOf(log.getUserId()) : "",
        username,
        log.getAction(),
        log.getIp(),
        log.getStatus(),
        log.getDetail() != null ? log.getDetail() : "",
        log.getCreatedAt() != null ? log.getCreatedAt().toString() : "");
  }
}
