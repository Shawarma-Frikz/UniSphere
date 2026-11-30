package com.unisphere.identity.application;

import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class IdentityClockConfiguration {
    @Bean
    Clock identityClock() { return Clock.systemUTC(); }
}
