package lv.brivadiena.backend.repository;

import lv.brivadiena.backend.model.GoogleReview;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface GoogleReviewRepository extends JpaRepository<GoogleReview, Long> {

    /** Reviews that have text; ratings without text are not listed on the site. */
    Page<GoogleReview> findByReviewTextIsNotNull(Pageable pageable);
}
