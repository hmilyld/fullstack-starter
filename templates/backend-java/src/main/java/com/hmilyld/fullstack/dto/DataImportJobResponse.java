package com.hmilyld.fullstack.dto;

/** 完整导入任务创建结果。 */
public record DataImportJobResponse(String jobId, String jobToken, String status) {}
