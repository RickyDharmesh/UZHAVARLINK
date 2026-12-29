package com.uzhavarlink.repository;

import com.uzhavarlink.entity.ListingEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ListingRepository extends JpaRepository<ListingEntity,Long> {
    boolean existsByIdAndFarmerId(Long id, Long farmerId);
}
