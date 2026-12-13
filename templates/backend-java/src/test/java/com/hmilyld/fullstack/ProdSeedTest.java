package com.hmilyld.fullstack;

import static org.assertj.core.api.Assertions.assertThat;

import com.hmilyld.fullstack.entity.User;
import com.hmilyld.fullstack.repository.UserRepository;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** 生产 profile 下不保留演示账号，admin 的演示口令必须被替换掉。 */
@SpringBootTest
@ActiveProfiles("prod")
class ProdSeedTest {

  @Autowired private UserRepository userRepository;

  private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder();

  @DynamicPropertySource
  static void datasource(DynamicPropertyRegistry registry) {
    String db =
        System.getProperty("java.io.tmpdir") + "/java-prod-seed-" + UUID.randomUUID() + ".db";
    registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + db);
    registry.add(
        "app.data.tmp-dir", () -> System.getProperty("java.io.tmpdir") + "/java-prod-seed-tmp");
    registry.add("app.rate-limit.max-attempts", () -> "10000");
  }

  @Test
  void removesDemoAccountsAndRotatesTheAdminPassword() {
    for (String username : new String[] {"zhangsan", "lisi", "wangwu", "zhaoliu"}) {
      assertThat(userRepository.findByUsername(username)).as(username).isEmpty();
    }

    User admin = userRepository.findByUsername("admin").orElseThrow();
    assertThat(passwordEncoder.matches("123456", admin.getPasswordHash()))
        .as("demo admin password must be rotated")
        .isFalse();
  }
}
