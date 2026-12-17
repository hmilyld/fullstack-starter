package com.hmilyld.fullstack.common;

/** 一条待写入的审计记录。业务事务提交后再落库，避免审计失败影响业务。 */
public record AuditEvent(
    Long userId, String username, String action, String ip, String status, String detail) {}
