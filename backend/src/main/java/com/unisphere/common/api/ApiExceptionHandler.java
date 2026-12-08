package com.unisphere.common.api;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.slf4j.MDC;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.http.converter.HttpMessageNotReadableException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.springframework.http.HttpHeaders;
import org.springframework.beans.factory.ObjectProvider;
import io.micrometer.core.instrument.MeterRegistry;
import com.unisphere.identity.application.IdentityException;
import com.unisphere.identity.application.RateLimitExceededException;
import com.unisphere.catalogue.application.CatalogueException;
import com.unisphere.enrollment.application.EnrollmentException;
import com.unisphere.scheduling.application.SchedulingException;
import com.unisphere.communication.application.CommunicationException;
import com.unisphere.complaints.application.ComplaintException;
import com.unisphere.grading.application.GradingException;

@RestControllerAdvice
public class ApiExceptionHandler {
    private static final Logger LOGGER = LoggerFactory.getLogger(ApiExceptionHandler.class);
    private final ObjectProvider<MeterRegistry> meterRegistry;

    public ApiExceptionHandler(ObjectProvider<MeterRegistry> meterRegistry) {
        this.meterRegistry = meterRegistry;
    }

    @ExceptionHandler(IdentityException.class)
    ResponseEntity<ProblemDetail> identity(IdentityException exception, HttpServletRequest request) {
        ProblemDetail problem = problem(exception.status(), exception.status().getReasonPhrase(), exception.code(), request);
        problem.setDetail(exception.safeDetail());
        return ResponseEntity.status(exception.status()).body(problem);
    }

    @ExceptionHandler(CatalogueException.class)
    ResponseEntity<ProblemDetail> catalogue(CatalogueException exception, HttpServletRequest request) {
        ProblemDetail problem = problem(exception.status(), exception.status().getReasonPhrase(), exception.code(), request);
        problem.setDetail(exception.safeDetail());
        return ResponseEntity.status(exception.status()).body(problem);
    }

    @ExceptionHandler(EnrollmentException.class)
    ResponseEntity<ProblemDetail> enrollment(EnrollmentException exception, HttpServletRequest request) {
        ProblemDetail problem = problem(exception.status(), exception.status().getReasonPhrase(), exception.code(), request);
        problem.setDetail(exception.safeDetail());
        return ResponseEntity.status(exception.status()).body(problem);
    }

    @ExceptionHandler(SchedulingException.class)
    ResponseEntity<ProblemDetail> scheduling(SchedulingException exception, HttpServletRequest request) {
        ProblemDetail problem = problem(exception.status(), exception.status().getReasonPhrase(), exception.code(), request);
        problem.setDetail(exception.safeDetail());
        return ResponseEntity.status(exception.status()).body(problem);
    }

    @ExceptionHandler(CommunicationException.class)
    ResponseEntity<ProblemDetail> communication(CommunicationException exception, HttpServletRequest request) {
        ProblemDetail problem=problem(exception.status(),exception.status().getReasonPhrase(),exception.code(),request);
        problem.setDetail(exception.safeDetail());return ResponseEntity.status(exception.status()).body(problem);
    }

    @ExceptionHandler(ComplaintException.class)
    ResponseEntity<ProblemDetail> complaint(ComplaintException exception, HttpServletRequest request) {
        ProblemDetail problem=problem(exception.status(),exception.status().getReasonPhrase(),exception.code(),request);
        problem.setDetail(exception.safeDetail());return ResponseEntity.status(exception.status()).body(problem);
    }

    @ExceptionHandler(GradingException.class)
    ResponseEntity<ProblemDetail> grading(GradingException exception, HttpServletRequest request) {
        ProblemDetail problem = problem(exception.status(), exception.status().getReasonPhrase(), exception.code(), request);
        problem.setDetail(exception.safeDetail());
        return ResponseEntity.status(exception.status()).body(problem);
    }

    @ExceptionHandler(RateLimitExceededException.class)
    ResponseEntity<ProblemDetail> rateLimit(RateLimitExceededException exception, HttpServletRequest request) {
        MeterRegistry meters = meterRegistry.getIfAvailable();
        if (meters != null) meters.counter("unisphere.rate_limit.rejections").increment();
        ProblemDetail problem = problem(HttpStatus.TOO_MANY_REQUESTS, "Too many requests", "RATE_LIMIT_EXCEEDED", request);
        problem.setDetail("Too many attempts were made. Wait before trying again.");
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, Long.toString(exception.retryAfterSeconds())).body(problem);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ProblemDetail> validation(MethodArgumentNotValidException exception, HttpServletRequest request) {
        ProblemDetail problem = problem(HttpStatus.BAD_REQUEST, "Request validation failed", "VALIDATION_FAILED", request);
        List<Map<String, String>> fields = exception.getBindingResult().getFieldErrors().stream()
                .map(ApiExceptionHandler::fieldError).toList();
        problem.setProperty("fieldErrors", fields);
        problem.setDetail("One or more request fields are invalid.");
        return ResponseEntity.badRequest().body(problem);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<ProblemDetail> malformed(HttpMessageNotReadableException exception, HttpServletRequest request) {
        ProblemDetail problem = problem(HttpStatus.BAD_REQUEST, "Malformed request", "MALFORMED_REQUEST", request);
        problem.setDetail("The request body is missing or could not be parsed.");
        return ResponseEntity.badRequest().body(problem);
    }

    @ExceptionHandler(AccessDeniedException.class)
    ResponseEntity<ProblemDetail> denied(AccessDeniedException exception, HttpServletRequest request) {
        ProblemDetail problem = problem(HttpStatus.FORBIDDEN, "Forbidden", "ACCESS_DENIED", request);
        problem.setDetail("You do not have permission to perform this action.");
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(problem);
    }

    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    ResponseEntity<ProblemDetail> notFound(Exception exception, HttpServletRequest request) {
        ProblemDetail problem = problem(HttpStatus.NOT_FOUND, "Not found", "RESOURCE_NOT_FOUND", request);
        problem.setDetail("No resource matches this request.");
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(problem);
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> unexpected(Exception exception, HttpServletRequest request) {
        LOGGER.error("Unhandled API exception (requestId={}, method={}, path={})",
                MDC.get("requestId"), request.getMethod(), request.getRequestURI(), exception);
        ProblemDetail problem = problem(HttpStatus.INTERNAL_SERVER_ERROR, "Internal server error", "INTERNAL_ERROR", request);
        problem.setDetail("The server could not complete the request.");
        return ResponseEntity.internalServerError().body(problem);
    }

    private static Map<String, String> fieldError(FieldError error) {
        return Map.of("field", error.getField(), "message", error.getDefaultMessage() == null ? "Invalid value" : error.getDefaultMessage());
    }

    private static ProblemDetail problem(HttpStatus status, String title, String code, HttpServletRequest request) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, title);
        problem.setTitle(title);
        problem.setInstance(java.net.URI.create(request.getRequestURI()));
        problem.setProperty("code", code);
        problem.setProperty("timestamp", Instant.now().toString());
        problem.setProperty("requestId", MDC.get("requestId") == null ? "unavailable" : MDC.get("requestId"));
        return problem;
    }
}
