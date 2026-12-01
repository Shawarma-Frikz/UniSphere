package com.unisphere.enrollment.application;

import org.springframework.http.HttpStatus;

public class EnrollmentException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final String safeDetail;
    public EnrollmentException(HttpStatus status,String code,String safeDetail){super(safeDetail);this.status=status;this.code=code;this.safeDetail=safeDetail;}
    public HttpStatus status(){return status;} public String code(){return code;} public String safeDetail(){return safeDetail;}
}
