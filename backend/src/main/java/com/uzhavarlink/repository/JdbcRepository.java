package com.uzhavarlink.repository;

import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcRepository {
    private final JdbcTemplate jdbc;
    public JdbcRepository(JdbcTemplate jdbc) { this.jdbc = jdbc; }
    public List<Map<String,Object>> queryForList(String sql, Object... args) { return jdbc.queryForList(sql, args); }
    public Map<String,Object> queryForMap(String sql, Object... args) { return jdbc.queryForMap(sql, args); }
    public <T> T queryForObject(String sql, Class<T> type, Object... args) { return jdbc.queryForObject(sql, type, args); }
    public <T> T queryForObject(String sql, Object[] args, Class<T> type) { return jdbc.queryForObject(sql, args, type); }
    public int update(String sql, Object... args) { return jdbc.update(sql, args); }
}
