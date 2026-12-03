package com.unisphere.grading.application;

import org.springframework.http.HttpStatus;

public class GradingException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final String safeDetail;

    public GradingException(HttpStatus status, String code, String safeDetail) {
        super(safeDetail);
        this.status = status;
        this.code = code;
        this.safeDetail = safeDetail;
    }

    public HttpStatus status() {
        return status;
    }

    public String code() {
        return code;
    }

    public String safeDetail() {
        return safeDetail;
    }
}
