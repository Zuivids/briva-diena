package lv.brivadiena.backend;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

@SpringBootTest(properties = {
		"app.jwt-secret=test-only-jwt-secret-0123456789abcdef0123456789",
		"app.encryption-key=test-only-encryption-key-0123456789abcdef0123"
})
class BackendApplicationTests {

	@Test
	void contextLoads() {
	}

}
