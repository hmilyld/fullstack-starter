package com.hmilyld.fullstack.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class MenuGroupUpdateRequest {
  @NotBlank(message = "菜单名称不能为空")
  @Size(max = 100)
  private String name;
}
