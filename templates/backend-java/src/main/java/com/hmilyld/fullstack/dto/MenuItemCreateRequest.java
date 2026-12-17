package com.hmilyld.fullstack.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class MenuItemCreateRequest {
  @NotBlank(message = "权限编码不能为空")
  @Size(max = 100)
  private String permissionCode;

  @NotBlank(message = "菜单名称不能为空")
  @Size(max = 100)
  private String name;

  @NotBlank(message = "分组不能为空")
  private String groupId;

  @NotBlank
  @Size(max = 255)
  @Pattern(regexp = "^/(?!/).*", message = "路由必须以单个 / 开头")
  private String route;

  @Size(max = 50)
  private String icon = "circle";

  private Boolean hidden = false;
}
