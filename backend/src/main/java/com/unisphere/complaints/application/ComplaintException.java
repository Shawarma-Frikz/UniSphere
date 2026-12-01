package com.unisphere.complaints.application;

import org.springframework.http.HttpStatus;

public class ComplaintException extends RuntimeException {
    private final HttpStatus status;private final String code;
    public ComplaintException(HttpStatus status,String code,String detail){super(detail);this.status=status;this.code=code;}
    public HttpStatus status(){return status;}public String code(){return code;}public String safeDetail(){return getMessage();}
}
