package com.hmilyld.fullstack.service;

import com.hmilyld.fullstack.common.ApiResponse;
import com.hmilyld.fullstack.common.AppException;
import com.hmilyld.fullstack.common.InvalidOperationException;
import com.hmilyld.fullstack.common.i18n.MessageResolver;
import com.hmilyld.fullstack.dto.PublicConfigResponse;
import com.hmilyld.fullstack.dto.SystemConfigResponse;
import com.hmilyld.fullstack.dto.SystemConfigUpdateRequest;
import com.hmilyld.fullstack.entity.SystemConfig;
import com.hmilyld.fullstack.repository.SystemConfigRepository;
import jakarta.mail.internet.MimeMessage;
import java.net.SocketTimeoutException;
import java.util.Properties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailException;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 系统设置领域。 */
@Service
public class SystemConfigService {

  private static final String MASK = "****";

  @Autowired private SystemConfigRepository systemConfigRepository;
  @Autowired private MessageResolver messageResolver;

  public SystemConfig getConfig() {
    return systemConfigRepository
        .findById(1L)
        .orElseGet(
            () -> {
              SystemConfig config = new SystemConfig();
              config.setId(1L);
              return systemConfigRepository.save(config);
            });
  }

  public ApiResponse<SystemConfigResponse> getConfigOut() {
    return ApiResponse.success(toResponse(getConfig()));
  }

  @Transactional
  public ApiResponse<SystemConfigResponse> updateConfig(SystemConfigUpdateRequest req) {
    SystemConfig config = getConfig();

    if (req.getSiteName() != null) config.setSiteName(req.getSiteName());
    if (req.getSiteDescription() != null) config.setSiteDescription(req.getSiteDescription());
    if (req.getKeywords() != null) config.setKeywords(req.getKeywords());
    if (req.getMaintenanceEnabled() != null)
      config.setMaintenanceEnabled(req.getMaintenanceEnabled());
    if (req.getMaintenanceMessage() != null)
      config.setMaintenanceMessage(req.getMaintenanceMessage());
    if (req.getOpenRegistration() != null) config.setOpenRegistration(req.getOpenRegistration());
    if (req.getManualReview() != null) config.setManualReview(req.getManualReview());
    if (req.getDefaultRoleId() != null) config.setDefaultRoleId(req.getDefaultRoleId());
    if (req.getWelcomeMessage() != null) config.setWelcomeMessage(req.getWelcomeMessage());
    if (req.getDefaultLocale() != null) config.setDefaultLocale(req.getDefaultLocale());
    if (req.getSmtpEnabled() != null) config.setSmtpEnabled(req.getSmtpEnabled());
    if (req.getSmtpHost() != null) config.setSmtpHost(req.getSmtpHost());
    if (req.getSmtpPort() != null) config.setSmtpPort(req.getSmtpPort());
    if (req.getSmtpUsername() != null) config.setSmtpUsername(req.getSmtpUsername());
    // 脱敏掩码（"****"）不允许写回，避免覆盖真实 SMTP 密码；空字符串表示清除密码
    if (req.getSmtpPassword() != null && !req.getSmtpPassword().contains("*")) {
      config.setSmtpPassword(req.getSmtpPassword());
    }
    if (req.getSmtpFromName() != null) config.setSmtpFromName(req.getSmtpFromName());
    if (req.getSmtpFromEmail() != null) config.setSmtpFromEmail(req.getSmtpFromEmail());
    if (req.getSmtpUseSsl() != null) config.setSmtpUseSsl(req.getSmtpUseSsl());

    systemConfigRepository.save(config);
    return ApiResponse.success(toResponse(config));
  }

  /** 校验 SMTP 配置是否可用，不满足时抛业务异常。 */
  public SystemConfig requireSmtpReady() {
    SystemConfig config = getConfig();
    if (!Boolean.TRUE.equals(config.getSmtpEnabled())) {
      throw new InvalidOperationException("邮件服务未启用，请先开启SMTP配置");
    }
    if (config.getSmtpHost() == null || config.getSmtpHost().isEmpty()) {
      throw new InvalidOperationException("SMTP服务器配置不完整");
    }
    if (config.getSmtpUsername() == null || config.getSmtpUsername().isEmpty()) {
      throw new InvalidOperationException("SMTP用户名或密码未配置");
    }
    return config;
  }

  public ApiResponse<PublicConfigResponse> publicConfig() {
    SystemConfig config = getConfig();
    return ApiResponse.success(
        new com.hmilyld.fullstack.dto.PublicConfigResponse(
            config.getSiteName(),
            config.getSiteDescription(),
            Boolean.TRUE.equals(config.getMaintenanceEnabled()),
            config.getMaintenanceMessage(),
            Boolean.TRUE.equals(config.getOpenRegistration()),
            Boolean.TRUE.equals(config.getManualReview()),
            config.getDefaultLocale()));
  }

  public static SystemConfigResponse toResponse(SystemConfig config) {
    return new SystemConfigResponse(
        config.getSiteName(),
        config.getSiteDescription(),
        config.getKeywords(),
        Boolean.TRUE.equals(config.getMaintenanceEnabled()),
        config.getMaintenanceMessage(),
        Boolean.TRUE.equals(config.getOpenRegistration()),
        Boolean.TRUE.equals(config.getManualReview()),
        config.getDefaultRoleId(),
        config.getWelcomeMessage(),
        config.getDefaultLocale(),
        Boolean.TRUE.equals(config.getSmtpEnabled()),
        config.getSmtpHost(),
        config.getSmtpPort() == null ? 0 : config.getSmtpPort(),
        config.getSmtpUsername(),
        MASK,
        config.getSmtpFromName(),
        config.getSmtpFromEmail(),
        Boolean.TRUE.equals(config.getSmtpUseSsl()));
  }

  /** 发送测试邮件。业务逻辑留在 service，控制器只做 HTTP 映射。 */
  public ApiResponse<Void> testEmail(String email) {
    SystemConfig config = requireSmtpReady();
    try {
      JavaMailSender mailSender = createMailSender(config);
      MimeMessage message = mailSender.createMimeMessage();
      MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
      helper.setSubject("测试邮件 - 管理系统");
      helper.setFrom(config.getSmtpFromEmail());
      helper.setTo(email);
      helper.setText("这是一封测试邮件，说明您的邮件配置已成功生效。");
      mailSender.send(message);
      return new ApiResponse<>(0, messageResolver.localize("测试邮件发送成功"), null);
    } catch (MailAuthenticationException e) {
      throw new AppException("SMTP认证失败，请检查用户名和密码");
    } catch (MailSendException e) {
      Throwable cause = e.getMostSpecificCause();
      if (cause instanceof java.net.ConnectException
          || cause instanceof java.net.UnknownHostException) {
        throw new AppException("无法连接到SMTP服务器，请检查服务器地址和端口");
      }
      if (cause instanceof SocketTimeoutException) {
        throw new AppException("SMTP连接超时，请检查网络或服务器配置");
      }
      throw new AppException(
          "邮件发送失败: " + (cause.getMessage() != null ? cause.getMessage() : "未知错误"));
    } catch (jakarta.mail.MessagingException e) {
      throw new AppException("邮件发送失败: " + (e.getMessage() != null ? e.getMessage() : "未知错误"));
    } catch (MailException e) {
      throw new AppException("邮件发送失败: 未知错误");
    }
  }

  private JavaMailSender createMailSender(SystemConfig config) {
    JavaMailSenderImpl sender = new JavaMailSenderImpl();
    sender.setHost(config.getSmtpHost());
    sender.setPort(config.getSmtpPort());
    sender.setUsername(config.getSmtpUsername());
    sender.setPassword(config.getSmtpPassword());

    Properties props = sender.getJavaMailProperties();
    props.put("mail.smtp.auth", "true");
    props.put("mail.smtp.timeout", "10000");
    props.put("mail.smtp.connectiontimeout", "10000");

    if (Boolean.TRUE.equals(config.getSmtpUseSsl())) {
      props.put("mail.smtp.socketFactory.class", "javax.net.ssl.SSLSocketFactory");
      props.put("mail.smtp.socketFactory.port", String.valueOf(config.getSmtpPort()));
    } else {
      props.put("mail.smtp.starttls.enable", "true");
    }

    return sender;
  }
}
