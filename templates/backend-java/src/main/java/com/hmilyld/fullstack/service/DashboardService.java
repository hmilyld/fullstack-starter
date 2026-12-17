package com.hmilyld.fullstack.service;

import com.hmilyld.fullstack.common.ApiResponse;
import com.hmilyld.fullstack.dto.DashboardStatsResponse;
import com.hmilyld.fullstack.dto.DashboardTrendResponse;
import com.hmilyld.fullstack.entity.AuditLog;
import com.hmilyld.fullstack.repository.AuditLogRepository;
import com.hmilyld.fullstack.repository.UserRepository;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/** 仪表盘领域。三项指标是脚手架占位数据，接入真实业务后替换为实际查询。 */
@Service
public class DashboardService {

  @Autowired private UserRepository userRepository;
  @Autowired private AuditLogRepository auditLogRepository;

  public ApiResponse<DashboardStatsResponse> getStats() {
    Random random = new Random();
    return ApiResponse.success(
        new DashboardStatsResponse(
            userRepository.count(),
            random.nextInt(91) + 10,
            String.format("¥%,d", random.nextInt(90001) + 10000),
            String.format("+%d%%", random.nextInt(26) + 5)));
  }

  public ApiResponse<List<DashboardStatsResponse.ActivityItemResponse>> getActivity() {
    return ApiResponse.success(DashboardStatsResponse.sampleActivity());
  }

  /** 近 N 天（含今天）的操作趋势，空白天补 0。 */
  public ApiResponse<DashboardTrendResponse> getTrend(int days) {
    LocalDate today = LocalDate.now();
    LocalDate start = today.minusDays(days - 1L);

    // LinkedHashMap 保持时间顺序；HashMap 的迭代顺序是桶顺序，会把日期打乱
    Map<LocalDate, long[]> buckets = new LinkedHashMap<>();
    for (int index = 0; index < days; index++) {
      buckets.put(start.plusDays(index), new long[2]);
    }

    for (AuditLog entry :
        auditLogRepository.findByCreatedAtGreaterThanEqual(start.atStartOfDay())) {
      long[] counts = buckets.get(entry.getCreatedAt().toLocalDate());
      if (counts == null) continue;
      counts["success".equals(entry.getStatus()) ? 0 : 1]++;
    }

    List<DashboardTrendResponse.Point> points = new ArrayList<>();
    buckets.forEach(
        (date, counts) ->
            points.add(new DashboardTrendResponse.Point(date.toString(), counts[0], counts[1])));
    return ApiResponse.success(new DashboardTrendResponse(points));
  }
}
