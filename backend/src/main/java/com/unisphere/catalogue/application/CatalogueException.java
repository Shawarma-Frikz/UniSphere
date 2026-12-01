package com.unisphere.catalogue.application;

import org.springframework.http.HttpStatus;

public final class CatalogueException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final String safeDetail;
    public CatalogueException(HttpStatus status, String code, String detail) { super(detail); this.status=status; this.code=code; this.safeDetail=detail; }
    public HttpStatus status(){return status;} public String code(){return code;} public String safeDetail(){return safeDetail;}
}
