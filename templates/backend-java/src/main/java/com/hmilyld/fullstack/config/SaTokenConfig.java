package com.hmilyld.fullstack.config;

import cn.dev33.satoken.interceptor.SaInterceptor;
import com.hmilyld.fullstack.web.AuthEpochGuard;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** 注册 Sa-Token 拦截器；登录与会话版本判定在 {@link AuthEpochGuard}。 */
@Configuration
public class SaTokenConfig implements WebMvcConfigurer {

  @Autowired private AuthEpochGuard authEpochGuard;

  @Override
  public void addInterceptors(InterceptorRegistry registry) {
    registry
        .addInterceptor(
            new SaInterceptor().isAnnotation(true).setAuth(handler -> authEpochGuard.check()))
        .addPathPatterns("/api/**");
  }
}
