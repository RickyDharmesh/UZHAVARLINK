package com.uzhavarlink;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class UzhavarLinkApplication {
    public static void main(String[] args) {
        SpringApplication.run(UzhavarLinkApplication.class, args);
    }
}
