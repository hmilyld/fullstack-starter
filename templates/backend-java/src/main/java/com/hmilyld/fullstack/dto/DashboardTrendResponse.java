package com.hmilyld.fullstack.dto;

import java.util.List;

/** 近 N 天的操作趋势，按天聚合。 */
public record DashboardTrendResponse(List<Point> points) {

  public record Point(String date, long success, long failed) {}
}
