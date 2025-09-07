# Chat Portal - API Gateway Endpoint Mapping

This document outlines the API Gateway endpoints that will be used by the new chat portal.

**Gateway Base URL:** `http://localhost:8200`  
**Authentication:** All requests will include the `X-API-Key` header with the value `admin-key-12345`.

---

### 1. Health Check

- **Chat Command:** `health`
- **Purpose:** Check the status of the gateway and all connected services.
- **HTTP Method:** `GET`
- **Endpoint:** `/health`
- **Request Body:** None
- **Success Response:** JSON object with gateway and service health status.

---

### 2. Remote Shell Execution

- **Chat Command:** `shell <command_string>`
- **Example:** `shell ls -la /tmp`
- **Purpose:** Execute a shell command in the remote sandboxed environment.
- **HTTP Method:** `POST`
- **Endpoint:** `/api/shell/execute`
- **Request Body:** 
  ```json
  {
    "command": "<command_string>"
  }
  ```
- **Success Response:** JSON object containing the `stdout`, `stderr`, and `exit_code`.

---

### 3. AI Image Generation

- **Chat Command:** `image <prompt_string>`
- **Example:** `image a photo of a cat in a business suit`
- **Purpose:** Generate an image using the AI adapter. This is a two-step process.
- **Notes:** The UI will first make a request to `/generate` to start the job, then use the returned `generation_id` to poll the `/result` endpoint to get the final image URL.

#### Step 1: Initiate Generation
- **HTTP Method:** `POST`
- **Endpoint:** `/api/images/generate`
- **Request Body:** 
  ```json
  {
    "prompt": "<prompt_string>",
    "style": "photorealistic",
    "size": "1024x1024",
    "quality": "hd"
  }
  ```
- **Success Response:** JSON object with `generation_id` and `status`.

#### Step 2: Retrieve Result
- **HTTP Method:** `GET`
- **Endpoint:** `/api/images/result/{generation_id}`
- **Request Body:** None
- **Success Response:** JSON object containing the final image `url`.

---

### 4. Tool Listing

- **Chat Command:** `tools list`
- **Purpose:** Get a list of all available tools from the Tool Execution Service.
- **HTTP Method:** `GET`
- **Endpoint:** `/api/tools/list`
- **Request Body:** None
- **Success Response:** JSON object containing a list of available `tools` and their parameters.

---

### 5. Rate Limit Status

- **Chat Command:** `ratelimit`
- **Purpose:** Check the current API key's rate limit status.
- **HTTP Method:** `GET`
- **Endpoint:** `/api/rate-limit/status`
- **Query Parameters:** `?api_key=admin-key-12345`
- **Request Body:** None
- **Success Response:** JSON object with `limit`, `remaining`, and `reset_time`.
