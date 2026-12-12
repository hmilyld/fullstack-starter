package com.hmilyld.fullstack.dto;

/** 完整导入任务状态。 */
public record DataImportStatusResponse(String id, String status, String message, int progress) {}
