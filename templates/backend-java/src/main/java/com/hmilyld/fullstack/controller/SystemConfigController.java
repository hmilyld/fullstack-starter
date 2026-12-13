package com.hmilyld.fullstack.controller;

import cn.dev33.satoken.annotation.SaCheckPermission;
import com.hmilyld.fullstack.common.ApiResponse;
import com.hmilyld.fullstack.dto.SystemConfigResponse;
import com.hmilyld.fullstack.dto.SystemConfigUpdateRequest;
import com.hmilyld.fullstack.dto.TestEmailRequest;
import com.hmilyld.fullstack.service.SystemConfigService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/system")
public class SystemConfigController {

  @Autowired private SystemConfigService systemConfigService;

  @GetMapping("/config")
  @SaCheckPermission("settings")
  public ApiResponse<SystemConfigResponse> getConfig() {
    return systemConfigService.getConfigOut();
  }

  @PutMapping("/config")
  @SaCheckPermission("settings.edit")
  public ApiResponse<SystemConfigResponse> updateConfig(
      @RequestBody @Valid SystemConfigUpdateRequest req) {
    return systemConfigService.updateConfig(req);
  }

  @PostMapping("/test-email")
  @SaCheckPermission("settings.edit")
  public ApiResponse<Void> testEmail(@RequestBody @Valid TestEmailRequest req) {
    return systemConfigService.testEmail(req.getEmail());
  }
}
