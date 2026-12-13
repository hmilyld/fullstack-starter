package com.hmilyld.fullstack.web;

import cn.dev33.satoken.exception.NotLoginException;
import cn.dev33.satoken.stp.StpUtil;
import com.hmilyld.fullstack.service.AppStateService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * 登录校验与全局会话版本比对。
 *
 * <p>放在 web 层而不是 {@code config}：配置类只负责注册拦截器。会话版本在导入成功后轮换， 旧令牌必须立刻 401，因此这里每次请求都读一次 {@code
 * app_state}。
 */
@Component
public class AuthEpochGuard {

  private static final List<String> EXCLUDE_PATHS =
      List.of("/api/auth/login", "/api/auth/register", "/api/public/**");
  private static final Pattern DATA_IMPORT_STATUS = Pattern.compile("^/api/data/import/[^/]+$");

  @Autowired private AppStateService appStateService;

  /** 由 SaInterceptor 在 /api/** 上调用。 */
  public void check() {
    ServletRequestAttributes attributes =
        (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
    if (attributes == null) return;

    HttpServletRequest request = attributes.getRequest();
    String path = request.getRequestURI();
    if (isExcluded(path)) return;

    StpUtil.checkLogin();
    Object authEpoch = StpUtil.getSession().get("authEpoch");
    if (!appStateService.getSessionEpoch().equals(authEpoch)) {
      StpUtil.logout();
      throw new NotLoginException(
          "登录状态已失效，请重新登录", StpUtil.getLoginType(), NotLoginException.INVALID_TOKEN);
    }
  }

  private boolean isExcluded(String path) {
    if (DATA_IMPORT_STATUS.matcher(path).matches()) return true;
    for (String pattern : EXCLUDE_PATHS) {
      if (pattern.endsWith("/**")) {
        if (path.startsWith(pattern.substring(0, pattern.length() - 3))) return true;
      } else if (path.equals(pattern)) {
        return true;
      }
    }
    return false;
  }
}
