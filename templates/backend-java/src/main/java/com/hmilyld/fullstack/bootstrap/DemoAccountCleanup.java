package com.hmilyld.fullstack.bootstrap;

import com.hmilyld.fullstack.entity.User;
import com.hmilyld.fullstack.repository.UserRepository;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * 生产 profile 下移除演示账号。
 *
 * <p>演示账号由 V1 迁移种入（迁移一旦执行不能改），因此这里在启动后处理：只对仍然使用演示口令的账号生效， 不会动真实账号。admin
 * 的口令换成随机值并打印一次，避免生成的项目带着已知口令上线。
 */
@Component
@Profile("prod")
public class DemoAccountCleanup implements ApplicationRunner {

  private static final Logger log = LoggerFactory.getLogger(DemoAccountCleanup.class);

  private static final String DEMO_PASSWORD = "123456";
  private static final String ADMIN_USERNAME = "admin";
  private static final List<String> DEMO_USERNAMES =
      List.of("zhangsan", "lisi", "wangwu", "zhaoliu");

  private final UserRepository userRepository;
  private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
  private final SecureRandom random = new SecureRandom();

  @Autowired
  public DemoAccountCleanup(UserRepository userRepository) {
    this.userRepository = userRepository;
  }

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    for (String username : DEMO_USERNAMES) {
      userRepository
          .findByUsername(username)
          .filter(this::stillUsesDemoPassword)
          .ifPresent(
              user -> {
                userRepository.delete(user);
                log.warn("prod profile: removed demo account '{}'", username);
              });
    }

    userRepository
        .findByUsername(ADMIN_USERNAME)
        .filter(this::stillUsesDemoPassword)
        .ifPresent(
            user -> {
              String password = randomPassword();
              user.setPasswordHash(passwordEncoder.encode(password));
              userRepository.save(user);
              log.warn(
                  "prod profile: rotated the demo admin password. New password (shown once): {}",
                  password);
            });
  }

  private boolean stillUsesDemoPassword(User user) {
    return passwordEncoder.matches(DEMO_PASSWORD, user.getPasswordHash());
  }

  private String randomPassword() {
    byte[] bytes = new byte[18];
    random.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }
}
