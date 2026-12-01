package com.unisphere.communication.application;

import org.springframework.http.HttpStatus;

public class CommunicationException extends RuntimeException {
    private final HttpStatus status; private final String code;
    public CommunicationException(HttpStatus status,String code,String detail){super(detail);this.status=status;this.code=code;}
    public HttpStatus status(){return status;} public String code(){return code;} public String safeDetail(){return getMessage();}
}
