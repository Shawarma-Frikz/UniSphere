package com.unisphere;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.test.web.servlet.MockMvc;
import com.unisphere.common.api.FoundationController;

@WebMvcTest(FoundationController.class)
class FoundationControllerTest {
    @Autowired
    private MockMvc mockMvc;

    @Test
    void rootReportsFoundationReady() throws Exception {
        mockMvc.perform(get("/api/v1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.application").value("UniSphere"))
                .andExpect(jsonPath("$.status").value("ready"));
    }
}
