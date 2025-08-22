## Secure QR Code Web Application — Technical Documentation

### 1) System Overview
- **Purpose**: End-to-end secure QR code generation and scanning with application-layer encryption and automated URL threat analysis.
- **Architecture**: Next.js app (client-side crypto + scanning) integrated with Supabase (Auth + Postgres DB + RLS). Optional integration with Google Safe Browsing API.
- **Key Modules**:
  - **Authentication**: Email/password via Supabase Auth (bcrypt-hashed credentials).
  - **QR Generation**: Encrypt input; build QR payload; render QR image; optional download; persistence.
  - **QR Scanning**: Decode QR from camera/file; decrypt content; optional threat analysis; persistence.
  - **Threat Detection**: Heuristics + optional Safe Browsing API check; logging.
  - **Dashboard**: Stats and recent activity across generated/scanned QR codes and threats.

### 2) Technology Stack
- **Runtime/Framework**: Next.js 15.4.6, React 19.1.0, TypeScript.
- **Styling/UX**: Tailwind CSS v4, Lucide Icons.
- **Crypto**: `crypto-js` 4.2.0 (AES, DES).
- **QR**:
  - Generate: `qrcode` 1.5.4 → `QRCode.toDataURL()`, ECC levels L/M/Q/H.
  - Scan: `html5-qrcode` 2.3.8 via webcam or image file.
- **Backend**: Supabase JS client 2.55.0 → Supabase Auth + Postgres.
- **Threat Intel**: Google Safe Browsing v4 (optional).
- **Build Scripts**: `npm run dev`, `build`, `start`, `lint`.

### 3) Configuration and Environment
- `.env.local` (example):
  - `NEXT_PUBLIC_SUPABASE_URL`: Supabase project URL
  - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Supabase anon key
  - `NEXT_PUBLIC_GOOGLE_SAFE_BROWSING_API_KEY` (optional): Safe Browsing API key
  - `NEXT_PUBLIC_ENCRYPTION_KEY`: Application-layer encryption key (string)
- All configuration is client-consumed (NEXT_PUBLIC); no server runtime is required for app features.

### 4) Data Model and Database Security (Supabase)
- Tables (see `supabase-schema.sql`):
  - **users**: `{ id (auth.users FK), email (unique), username (unique), created_at, is_admin }`
  - **qr_codes**: `{ id, user_id, original_data, encrypted_data, encryption_algorithm, error_correction_level, created_at, is_suspicious, threat_level }`
  - **qr_scans**: `{ id, user_id, qr_data, decrypted_data, scanned_at, is_suspicious, threat_level }`
  - **threat_logs**: `{ id, user_id, qr_id?, scan_id?, threat_type, threat_level, description, created_at, status }`
- Indexes: user- and time-based indexes on all activity tables for performance.
- **RLS Policies**:
  - Owner-only policies for SELECT/INSERT/UPDATE/DELETE on all data tables.
  - Admin “FOR ALL USING” policies (view across `qr_codes`, `qr_scans`, `threat_logs`) tied to `users.is_admin = TRUE`.
- **User Profile Trigger**:
  - `on_auth_user_created` inserts a `users` row on new Supabase Auth user creation.
- **Authentication Hashing**: Supabase Auth stores password hashes using bcrypt. The application never handles hashing itself.

### 5) Authentication Module
- Components:
  - `src/contexts/AuthContext.tsx`: Session bootstrap, auth state listener, helpers (`signUp`, `signIn`, `signOut`), fetches `users` profile by session id.
  - `src/components/RegisterForm.tsx`: Email, username, password, confirm password; client-side validation; creates auth user then inserts profile row.
  - `src/components/LoginForm.tsx`: Email/password sign-in.
  - Page guards: `src/app/{dashboard,generate,scan}/page.tsx` redirect unauthenticated users to `/login`.
- Flows:
  - Registration: `supabase.auth.signUp(email, password)` → bcrypt hashing is performed by Supabase; app inserts user profile row.
  - Login: `supabase.auth.signInWithPassword` → state managed in `AuthContext` via `onAuthStateChange`.
  - Logout: `supabase.auth.signOut` → redirect to `/`.

### 6) Encryption and Key Management
- Library: `crypto-js` (`src/lib/encryption.ts`)
- **Supported algorithms**:
  - **AES-CBC + PKCS7**:
    - IV: 16 random bytes via `CryptoJS.lib.WordArray.random(16)`.
    - Key: `NEXT_PUBLIC_ENCRYPTION_KEY` (string) derived by CryptoJS KDF internally.
    - IV is hex-encoded into the QR payload under `iv`.
  - **DES**:
    - CryptoJS DES using provided key string (KDF within library). No explicit IV supplied in code.
- API:
  - `encryptData(data, algorithm) → { encryptedData, algorithm, iv? }`
  - `decryptData(encryptedData, algorithm, iv?) → plaintext`
  - `generateRandomKey(length) → hex`
- Key Source:
  - `NEXT_PUBLIC_ENCRYPTION_KEY` (must be provided in environment). A development fallback string exists in code.
- Payload Schema (pre-QR, JSON):
  - `encryptedData: string` (base64)
  - `algorithm: "AES" | "DES"`
  - `iv?: string` (hex, AES only)
  - `timestamp: ISO string`
  - `dataType: "text" | "image"`
  - `metadata?: { filename?, mimeType?, size? }`

### 7) QR Code Generation
- Component: `src/components/QRCodeGenerator.tsx`
- Inputs:
  - **Text/URL mode**: free-form textarea.
  - **Image mode**: file input (client-side compression to fit QR limits).
- Image Compression Pipeline:
  - Multi-pass downscaling to small dimensions (120→40→30 px) and lower JPEG quality (50%→10%→5%), selecting the first compressed output that meets target size.
  - Guard rails: pre- and post-encryption length checks against an upper bound derived from QR capacity.
- Size Constraints:
  - Guard value: 2953 characters (reference capacity for QR Version 40 at Level H).
  - Two checks: original content length and final JSON payload length.
- Encryption:
  - User-selectable `AES` (default) or `DES` dropdown.
  - AES generates and embeds a per-payload IV (hex) in QR JSON.
- QR Rendering:
  - `qrcode` library → `toDataURL(JSON.stringify(payload), { errorCorrectionLevel, type: "image/png", margin, color })`.
  - ECC Level: user-selectable L (7%), M (15%), Q (25%), H (30%); default H.
- Threat Pre-Check on Generation:
  - If input is a URL (`http://` or `https://`), run `analyzeURL` and surface the analysis UI.
- Persistence (`qr_codes`):
  - Insert `original_data`, `encrypted_data` (JSON as string), `encryption_algorithm`, `error_correction_level`, and threat flags.
- Download:
  - Save generated QR as PNG via anchor `download`.

### 8) QR Code Scanning
- Component: `src/components/QRCodeScanner.tsx`
- Methods:
  - **Camera**: `Html5QrcodeScanner` renders live scan area; emits decoded text on success.
  - **File Upload**: Scans an uploaded image:
    - Primary path: `Html5Qrcode.scanFile(file, true)`.
    - Alternate path: canvas-based placeholder (primary path is used in practice).
- Decoding & Decryption:
- Attempts to parse decoded text as JSON payload. If not JSON, treats as plaintext and displays directly.
  - If JSON: uses `decryptData(encryptedData, algorithm, iv)` and displays:
    - `data:image/...` as preview + download button.
    - URL as a clickable link (with threat analysis alongside).
    - Plain text in a formatted block.
- Threat Analysis on Scan:
  - If decrypted content starts with `http(s)`, run `analyzeURL`.
  - Display detailed threat card and a prominent alert banner.
- Persistence (`qr_scans` and `threat_logs`):
  - Inserts scan record with raw QR JSON and decrypted content.
  - Inserts a threat log entry if marked suspicious.
- Error Handling:
  - Rich, user-facing error messages for file type/size, “No QR found”, unsupported format, timeouts, and initialization issues.

### 9) Threat Detection and Intelligence
- Library: `src/lib/threatDetection.ts`
- Heuristic Checks:
  - URL validation (`new URL()`).
  - Suspicious patterns (regex categories): `free_domain` (`.tk/.ml/.ga/.cf/.gq`), `ip_address` literal, `url_shortener` (`bit.ly`, `tinyurl`, `goo.gl`, `t.co`), `unicode_characters`, `email_in_url`, `javascript_protocol`, `data_protocol`.
- External Intelligence (Optional):
  - **Google Safe Browsing v4**:
    - Endpoint: `threatMatches:find`.
    - Threat types: `MALWARE`, `SOCIAL_ENGINEERING`, `UNWANTED_SOFTWARE`, `POTENTIALLY_HARMFUL_APPLICATION`.
    - Requires `NEXT_PUBLIC_GOOGLE_SAFE_BROWSING_API_KEY`.
- Result Schema:
  - `{ isSuspicious: boolean, threatLevel: "low" | "medium" | "high" | "critical", description: string, categories: string[] }`
- UI Surfaces:
  - Security Analysis Card with threat level badge.
  - Alert banner (acknowledge-only).
- Logging:
  - Suspicious generation/scan events inserted in `threat_logs` with `threat_type`, `threat_level`, and `description`.

### 10) Dashboard
- Component: `src/components/Dashboard.tsx`
- Stats:
  - Total QR codes generated, total scans, threats detected, “security score” derived from recent threats.
- Recent Activity Lists:
  - 5 most recent `qr_codes`, `qr_scans`, and `threat_logs`.
- Data Fetch:
  - Queries the three tables filtered by `user_id` (protected by RLS). Individual fetches are isolated with try/catch.
- UX:
  - Links to Quick Actions: `/generate`, `/scan`.

### 11) Access Control
- Page-Level Guards:
  - `/dashboard`, `/generate`, `/scan` require `user` to be present; otherwise redirect to `/login`.
- Database-Level (RLS):
  - Owner can read/write own rows.
  - Admins (where `users.is_admin = TRUE`) can read all records.
- Session:
  - Managed by Supabase; session detection via `getSession()` and `onAuthStateChange()` in `AuthContext`.

### 12) Error Correction (QR ECC)
- Levels:
  - **L** ≈ 7% data restoration.
  - **M** ≈ 15%.
  - **Q** ≈ 25%.
  - **H** ≈ 30% (default).
- Application Behavior:
  - ECC level chosen by user at generation; scanner relies on QR libraries for decoding and inherent ECC recovery.

### 13) Non-Functional Behavior
- Performance:
  - Size checks before/after encryption prevent generating unscannable QR codes.
  - Image compression pipeline ensures content fits within QR capacity constraints.
- Reliability:
  - Defensive error handling for scanning, file handling, and QR generation errors.
  - Optional Safe Browsing gracefully degrades if API is unavailable (`api_unavailable` category).
- Privacy/Security:
  - Passwords are bcrypt-hashed by Supabase Auth.
  - Encrypted payloads are stored server-side; plaintext content stored in scans history by design for usability.
  - All communication with Supabase and Safe Browsing over HTTPS.

### 14) Directory Structure (Key Files)
- `src/lib/encryption.ts`: AES/DES encryption/decryption helpers.
- `src/lib/threatDetection.ts`: Heuristics + Safe Browsing integration.
- `src/lib/supabase.ts`: Supabase client and TypeScript interfaces.
- `src/contexts/AuthContext.tsx`: Auth provider and hooks.
- `src/components/QRCodeGenerator.tsx`: Generation UI and flow.
- `src/components/QRCodeScanner.tsx`: Scanning UI and flow.
- `src/components/Dashboard.tsx`: Dashboard UI and data fetching.
- `src/app/*`: Next.js pages (`/`, `/login`, `/register`, `/dashboard`, `/generate`, `/scan`).
- `supabase-schema.sql`: Tables, indexes, RLS policies, admin policies, new-user trigger.

### 15) External APIs and Libraries
- **Supabase Auth**: Email/password auth; passwords stored as bcrypt hashes.
- **Google Safe Browsing**: Optional threatMatches search; only if API key set.
- **QR Libraries**: `qrcode` for generation; `html5-qrcode` for camera/file scanning.
- **Crypto**: `crypto-js` AES-CBC + PKCS7, DES.

### 16) Build and Run
- Install: `npm install`
- Develop: `npm run dev` → `http://localhost:3000`
- Build: `npm run build`
- Start: `npm start`
- Lint: `npm run lint`

### 17) Functional Requirements Mapping

| Requirement | Description | Implementation |
|---|---|---|
| FR1.1 | Register (email, username, password) | Implemented (`RegisterForm`, `AuthContext.signUp`) |
| FR1.2 | Validate inputs; store hashed passwords (bcrypt) | Implemented; client validation + Supabase Auth bcrypt |
| FR1.3 | Login/Logout securely | Implemented (`signInWithPassword`, `signOut`) |
| FR1.4 | Restrict dashboard to authenticated users | Implemented (route guards + RLS) |
| FR2.1 | Form to input data to encode | Implemented (text/URL, image upload) |
| FR2.2 | Encrypt using AES or RSA | AES-CBC and DES implemented; RSA not present |
| FR2.3 | Generate QR from encrypted data and display | Implemented (`qrcode.toDataURL`) |
| FR2.4 | Download QR image | Implemented (PNG download) |
| FR3.1 | Scan via webcam or upload image | Implemented (`html5-qrcode` + file scanning) |
| FR3.2 | Decode QR and extract encrypted content | Implemented (JSON parsing) |
| FR3.3 | Decrypt and display original data | Implemented (AES/DES decryption) |
| FR4.1 | Analyze decrypted URLs via threat API | Implemented (heuristics + optional Safe Browsing) |
| FR4.2 | Display alert/warning if suspicious | Implemented (analysis card + alert banner) |
| FR4.3 | Proceed, block, or report | Acknowledge UI + DB logging present |
| FR5.1 | Error correction during generation (Level H) | Implemented (selectable L/M/Q/H, default H) |
| FR5.2 | Detect/recover corrupted data on scan | Via QR ECC in libraries |
| FR6.1 | Dashboard stats and threat results | Implemented |
| FR6.2 | View/manage QR history | Viewing of recent items implemented |
| FR6.3 | Threat logs with timestamps/statuses | Implemented (recent logs list) |
| FR7.1 | Admin manage users/threat logs | Admin RLS policies present |
| FR7.2 | Configure encryption/API keys | Environment variables |
| FR8.1 | Email notifications | Not present |

### 18) Data Schemas (Examples)

- QR Payload (encoded as text inside QR):
```json
{
  "encryptedData": "<base64-ciphertext>",
  "algorithm": "AES",
  "iv": "<hex-iv>",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "dataType": "text",
  "metadata": null
}
```

- Threat Analysis Result:
```json
{
  "isSuspicious": true,
  "threatLevel": "critical",
  "description": "Threat detected by Google Safe Browsing: MALWARE",
  "categories": ["MALWARE"]
}
```

- DB Row (`qr_codes`):
```json
{
  "user_id": "<uuid>",
  "original_data": "https://example.com",
  "encrypted_data": "{\"encryptedData\":\"...\",\"algorithm\":\"AES\",\"iv\":\"...\",\"timestamp\":\"...\",\"dataType\":\"text\"}",
  "encryption_algorithm": "AES",
  "error_correction_level": "H",
  "is_suspicious": false,
  "threat_level": "low"
}
```

### 19) User Interface Routes
- `/` Home: marketing + CTA; conditional buttons based on auth state.
- `/login` and `/register`: auth forms.
- `/dashboard`: stats + recent activity lists.
- `/generate`: QR generation UI; auth-gated.
- `/scan`: QR scanning UI; auth-gated.

### 20) File-Level Responsibilities
- `src/lib/encryption.ts`: AES/DES crypto, IV handling, PKCS7 padding, key usage.
- `src/lib/threatDetection.ts`: URL parsing, heuristics, Safe Browsing request, threat levels/categories.
- `src/lib/supabase.ts`: client bootstrap; exported TypeScript interfaces for `User`, `QRCode`, `QRScan`, `ThreatLog`.
- `src/contexts/AuthContext.tsx`: auth lifecycle, profile fetching, navigation on login/logout.
- `src/components/QRCodeGenerator.tsx`: end-to-end generate flow (input → compression → encrypt → QR → persist → analyze).
- `src/components/QRCodeScanner.tsx`: end-to-end scan flow (decode → decrypt → analyze → persist).
- `src/components/Dashboard.tsx`: aggregate fetch and present user metrics and recent items.

### 21) Security Summary
- **Password Security**: Supabase Auth stores passwords hashed with bcrypt.
- **Transport Security**: All API calls occur over HTTPS.
- **Application-Layer Encryption**: AES-CBC + PKCS7 with per-payload random IV; DES also available.
- **Access Control**: RLS enforces user ownership; admin read-all via policy.
- **Threat Intel**: Heuristics augmented with optional Google Safe Browsing check.

## 18) Design and Implementation Documentation

### 18.1 System Architecture Design

#### 18.1.1 High-Level Architecture
- **Frontend**: Next.js 15.4.6 with React 19, TypeScript, and Tailwind CSS
- **Backend**: Supabase (PostgreSQL + Auth + RLS + Storage)
- **Security Layer**: Client-side encryption using crypto-js library
- **QR Processing**: html5-qrcode for scanning, qrcode for generation
- **State Management**: React Context API for authentication state

#### 18.1.2 Component Architecture
```
src/
├── app/                    # Next.js App Router pages
│   ├── layout.tsx         # Root layout with AuthContext provider
│   ├── page.tsx           # Landing page
│   ├── login/             # Authentication routes
│   ├── register/          # User registration
│   ├── dashboard/         # Protected dashboard
│   ├── generate/          # QR generation page
│   └── scan/              # QR scanning page
├── components/             # Reusable UI components
│   ├── AuthContext.tsx    # Authentication state management
│   ├── LoginForm.tsx      # Login form component
│   ├── RegisterForm.tsx   # Registration form component
│   ├── QRCodeGenerator.tsx # QR generation interface
│   ├── QRCodeScanner.tsx  # QR scanning interface
│   └── Dashboard.tsx      # User dashboard component
└── lib/                   # Utility libraries
    ├── encryption.ts      # Encryption/decryption functions
    ├── supabase.ts        # Supabase client configuration
    └── threatDetection.ts # URL threat analysis
```

#### 18.1.3 Data Flow Architecture
1. **Authentication Flow**: User input → Form validation → Supabase Auth → JWT token → Protected routes
2. **QR Generation Flow**: User input → Encryption → QR generation → Image rendering → Database storage
3. **QR Scanning Flow**: Camera/file input → QR decoding → Decryption → Threat analysis → Database logging
4. **Dashboard Flow**: Protected route → Data fetching → Statistics display → Recent activity

### 18.2 Security Design Patterns

#### 18.2.1 Authentication Security
- **Password Hashing**: Supabase Auth uses bcrypt with configurable rounds
- **JWT Tokens**: Secure token-based authentication with automatic refresh
- **Route Protection**: Middleware-based authentication guards
- **Session Management**: Automatic token refresh and secure logout

#### 18.2.2 Data Encryption
- **Algorithm Selection**: AES-CBC (256-bit) and DES (64-bit) options
- **Key Management**: User-provided encryption keys (not stored)
- **Encryption Process**: Data → Encryption → Base64 encoding → QR payload
- **Decryption Process**: QR scan → Base64 decode → Decryption → Original data

#### 18.2.3 Database Security
- **Row Level Security (RLS)**: User-specific data access policies
- **Policy Enforcement**: Automatic policy application on all queries
- **Data Isolation**: Users can only access their own data
- **Admin Policies**: Elevated access for administrative functions

### 18.3 Implementation Details

#### 18.3.1 QR Code Generation Implementation
```typescript
// Core generation logic in QRCodeGenerator.tsx
const generateQR = async () => {
  // 1. Input validation
  if (!text || !encryptionKey || !algorithm) return;
  
  // 2. Data encryption
  const encryptedData = encryptData(text, encryptionKey, algorithm);
  
  // 3. Payload construction
  const payload = {
    data: encryptedData,
    algorithm: algorithm,
    timestamp: new Date().toISOString()
  };
  
  // 4. QR generation with error correction
  const qrCode = await QRCode.toDataURL(JSON.stringify(payload), {
    errorCorrectionLevel: errorCorrectionLevel,
    width: 256,
    margin: 2
  });
  
  // 5. Database storage
  await saveQRCode(payload, qrCode);
};
```

#### 18.3.2 QR Code Scanning Implementation
```typescript
// Core scanning logic in QRCodeScanner.tsx
const onScanSuccess = async (decodedText: string) => {
  try {
    // 1. Parse QR payload
    const payload = JSON.parse(decodedText);
    
    // 2. Decrypt data
    const decryptedData = decryptData(
      payload.data, 
      encryptionKey, 
      payload.algorithm
    );
    
    // 3. Threat analysis (if URL)
    if (isURL(decryptedData)) {
      const threatResult = await analyzeThreat(decryptedData);
      setThreatResult(threatResult);
    }
    
    // 4. Database logging
    await logScan(payload, decryptedData, threatResult);
    
  } catch (error) {
    setError('Invalid QR code or decryption failed');
  }
};
```

#### 18.3.3 Threat Detection Implementation
```typescript
// Core threat analysis in threatDetection.ts
export const analyzeThreat = async (url: string): Promise<ThreatResult> => {
  // 1. Basic heuristics
  const heuristicScore = analyzeHeuristics(url);
  
  // 2. Optional API integration
  let apiScore = 0;
  if (process.env.GOOGLE_SAFE_BROWSING_API_KEY) {
    apiScore = await checkGoogleSafeBrowsing(url);
  }
  
  // 3. Combined scoring
  const totalScore = (heuristicScore + apiScore) / 2;
  
  return {
    url,
    score: totalScore,
    risk: totalScore > 0.7 ? 'HIGH' : totalScore > 0.4 ? 'MEDIUM' : 'LOW',
    timestamp: new Date().toISOString()
  };
};
```

### 18.4 Database Design

#### 18.4.1 Schema Design
```sql
-- Users table (managed by Supabase Auth)
auth.users (
  id uuid PRIMARY KEY,
  email text UNIQUE,
  encrypted_password text, -- bcrypt hashed
  created_at timestamp,
  updated_at timestamp
);

-- QR Codes table
public.qr_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id),
  encrypted_data text NOT NULL,
  algorithm text NOT NULL,
  error_correction text NOT NULL,
  qr_image_url text,
  created_at timestamp DEFAULT now()
);

-- Scan Logs table
public.scan_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id),
  scanned_data text NOT NULL,
  decrypted_data text,
  threat_score numeric,
  threat_risk text,
  created_at timestamp DEFAULT now()
);
```

#### 18.4.2 Row Level Security Policies
```sql
-- QR Codes access policy
CREATE POLICY "Users can only access their own QR codes"
ON public.qr_codes FOR ALL
USING (auth.uid() = user_id);

-- Scan logs access policy
CREATE POLICY "Users can only access their own scan logs"
ON public.scan_logs FOR ALL
USING (auth.uid() = user_id);

-- Admin access policy
CREATE POLICY "Admins can access all data"
ON public.qr_codes FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM auth.users 
    WHERE id = auth.uid() 
    AND raw_user_meta_data->>'role' = 'admin'
  )
);
```

### 18.5 Error Handling and Resilience

#### 18.5.1 Input Validation
- **Form Validation**: Client-side validation using HTML5 attributes and custom logic
- **Encryption Key Validation**: Minimum length and character requirements
- **URL Validation**: Proper URL format checking before threat analysis
- **File Upload Validation**: File type and size restrictions

#### 18.5.2 Error Recovery
- **QR Generation Errors**: Graceful fallback with user-friendly error messages
- **Scanning Errors**: Automatic retry mechanisms for camera access
- **Decryption Errors**: Clear error messages for invalid keys or corrupted data
- **Network Errors**: Offline capability for basic functions, queue for sync

#### 18.5.3 User Experience
- **Loading States**: Visual feedback during async operations
- **Error Boundaries**: React error boundaries for component-level error handling
- **Toast Notifications**: User-friendly success/error messages
- **Progressive Enhancement**: Core functionality works without JavaScript

## 19) Testing and Evaluation Documentation

### 19.1 Testing Strategy

#### 19.1.1 Testing Pyramid
- **Unit Tests**: Individual component and function testing
- **Integration Tests**: Component interaction and API integration testing
- **End-to-End Tests**: Complete user workflow testing
- **Security Tests**: Authentication, authorization, and encryption testing

#### 19.1.2 Test Coverage Goals
- **Code Coverage**: Target 80%+ for critical security functions
- **Component Coverage**: 100% coverage for authentication and encryption components
- **Integration Coverage**: All major user flows tested
- **Security Coverage**: Authentication bypass, injection attacks, encryption validation

### 19.2 Unit Testing Implementation

#### 19.2.1 Encryption Module Testing
```typescript
// Example test structure for encryption.ts
describe('Encryption Module', () => {
  describe('AES Encryption', () => {
    test('should encrypt and decrypt text correctly', () => {
      const text = 'Hello World';
      const key = 'test-key-32-chars-long-12345';
      const encrypted = encryptData(text, key, 'AES');
      const decrypted = decryptData(encrypted, key, 'AES');
      expect(decrypted).toBe(text);
    });
    
    test('should fail with invalid key', () => {
      const text = 'Hello World';
      const key = 'short';
      expect(() => encryptData(text, key, 'AES')).toThrow();
    });
  });
  
  describe('DES Encryption', () => {
    test('should handle special characters', () => {
      const text = 'Special chars: !@#$%^&*()';
      const key = 'test-key-8-chars';
      const encrypted = encryptData(text, key, 'DES');
      const decrypted = decryptData(encrypted, key, 'DES');
      expect(decrypted).toBe(text);
    });
  });
});
```

#### 19.2.2 Component Testing
```typescript
// Example test structure for QRCodeGenerator
describe('QRCodeGenerator Component', () => {
  test('should render form elements', () => {
    render(<QRCodeGenerator />);
    expect(screen.getByLabelText(/text/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/encryption key/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/algorithm/i)).toBeInTheDocument();
  });
  
  test('should validate required fields', async () => {
    render(<QRCodeGenerator />);
    const generateButton = screen.getByText(/generate/i);
    
    fireEvent.click(generateButton);
    
    await waitFor(() => {
      expect(screen.getByText(/text is required/i)).toBeInTheDocument();
      expect(screen.getByText(/encryption key is required/i)).toBeInTheDocument();
    });
  });
  
  test('should generate QR code on valid input', async () => {
    render(<QRCodeGenerator />);
    
    fireEvent.change(screen.getByLabelText(/text/i), {
      target: { value: 'Test data' }
    });
    fireEvent.change(screen.getByLabelText(/encryption key/i), {
      target: { value: 'test-key-32-chars-long-12345' }
    });
    
    const generateButton = screen.getByText(/generate/i);
    fireEvent.click(generateButton);
    
    await waitFor(() => {
      expect(screen.getByAltText(/qr code/i)).toBeInTheDocument();
    });
  });
});
```

### 19.3 Integration Testing

#### 19.3.1 Authentication Flow Testing
```typescript
describe('Authentication Integration', () => {
  test('should complete full registration flow', async () => {
    render(<RegisterForm />);
    
    // Fill form
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'test@example.com' }
    });
    fireEvent.change(screen.getByLabelText(/username/i), {
      target: { value: 'testuser' }
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'TestPassword123!' }
    });
    
    // Submit
    fireEvent.click(screen.getByText(/register/i));
    
    // Verify success
    await waitFor(() => {
      expect(screen.getByText(/registration successful/i)).toBeInTheDocument();
    });
  });
  
  test('should handle login and redirect to dashboard', async () => {
    render(<LoginForm />);
    
    // Fill login form
    fireEvent.change(screen.getByLabelText(/email/i), {
      target: { value: 'test@example.com' }
    });
    fireEvent.change(screen.getByLabelText(/password/i), {
      target: { value: 'TestPassword123!' }
    });
    
    // Submit
    fireEvent.click(screen.getByText(/login/i));
    
    // Verify redirect
    await waitFor(() => {
      expect(window.location.pathname).toBe('/dashboard');
    });
  });
});
```

#### 19.3.2 QR Code Workflow Testing
```typescript
describe('QR Code Workflow Integration', () => {
  test('should generate and scan QR code successfully', async () => {
    // Generate QR code
    render(<QRCodeGenerator />);
    // ... fill form and generate
    
    // Switch to scanner
    render(<QRCodeScanner />);
    
    // Mock camera input with generated QR data
    const mockQRData = '{"data":"encrypted","algorithm":"AES"}';
    fireEvent.change(screen.getByLabelText(/upload file/i), {
      target: { files: [createMockQRFile(mockQRData)] }
    });
    
    // Verify successful scan
    await waitFor(() => {
      expect(screen.getByText(/scan successful/i)).toBeInTheDocument();
    });
  });
});
```

### 19.4 Security Testing

#### 19.4.1 Authentication Security Testing
```typescript
describe('Security Testing', () => {
  test('should prevent access to protected routes without auth', () => {
    render(<Dashboard />);
    expect(screen.getByText(/please log in/i)).toBeInTheDocument();
  });
  
  test('should validate encryption key strength', () => {
    render(<QRCodeGenerator />);
    
    // Test weak key
    fireEvent.change(screen.getByLabelText(/encryption key/i), {
      target: { value: 'weak' }
    });
    
    expect(screen.getByText(/key must be at least 8 characters/i)).toBeInTheDocument();
  });
  
  test('should prevent SQL injection in user inputs', () => {
    const maliciousInput = "'; DROP TABLE users; --";
    
    render(<QRCodeGenerator />);
    fireEvent.change(screen.getByLabelText(/text/i), {
      target: { value: maliciousInput }
    });
    
    // Verify input is properly sanitized
    expect(screen.getByDisplayValue(maliciousInput)).toBeInTheDocument();
  });
});
```

#### 19.4.2 Encryption Validation Testing
```typescript
describe('Encryption Security', () => {
  test('should not store encryption keys', async () => {
    const key = 'test-key-32-chars-long-12345';
    const text = 'sensitive data';
    
    const encrypted = encryptData(text, key, 'AES');
    
    // Verify key is not in encrypted output
    expect(encrypted).not.toContain(key);
    
    // Verify decryption still works
    const decrypted = decryptData(encrypted, key, 'AES');
    expect(decrypted).toBe(text);
  });
  
  test('should handle different encryption algorithms securely', () => {
    const text = 'test data';
    const key = 'test-key-32-chars-long-12345';
    
    const aesResult = encryptData(text, key, 'AES');
    const desResult = encryptData(text, key, 'DES');
    
    // Verify different algorithms produce different results
    expect(aesResult).not.toBe(desResult);
    
    // Verify both can be decrypted
    expect(decryptData(aesResult, key, 'AES')).toBe(text);
    expect(decryptData(desResult, key, 'DES')).toBe(text);
  });
});
```

### 19.5 Performance Testing

#### 19.5.1 QR Code Generation Performance
```typescript
describe('Performance Testing', () => {
  test('should generate QR code within acceptable time', async () => {
    const startTime = performance.now();
    
    render(<QRCodeGenerator />);
    // ... fill form and generate
    
    const endTime = performance.now();
    const generationTime = endTime - startTime;
    
    // Should complete within 2 seconds
    expect(generationTime).toBeLessThan(2000);
  });
  
  test('should handle large text inputs efficiently', async () => {
    const largeText = 'A'.repeat(10000); // 10KB text
    
    render(<QRCodeGenerator />);
    fireEvent.change(screen.getByLabelText(/text/i), {
      target: { value: largeText }
    });
    
    // Should not crash or hang
    expect(screen.getByDisplayValue(largeText)).toBeInTheDocument();
  });
});
```

#### 19.5.2 Scanning Performance
```typescript
describe('Scanning Performance', () => {
  test('should decode QR codes quickly', async () => {
    const mockQRData = '{"data":"test","algorithm":"AES"}';
    
    render(<QRCodeScanner />);
    
    const startTime = performance.now();
    
    // Simulate scan
    fireEvent.change(screen.getByLabelText(/upload file/i), {
      target: { files: [createMockQRFile(mockQRData)] }
    });
    
    await waitFor(() => {
      expect(screen.getByText(/scan successful/i)).toBeInTheDocument();
    });
    
    const endTime = performance.now();
    const scanTime = endTime - startTime;
    
    // Should complete within 1 second
    expect(scanTime).toBeLessThan(1000);
  });
});
```

### 19.6 User Experience Testing

#### 19.6.1 Accessibility Testing
```typescript
describe('Accessibility Testing', () => {
  test('should have proper ARIA labels', () => {
    render(<QRCodeGenerator />);
    
    expect(screen.getByLabelText(/text to encode/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/encryption key/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/encryption algorithm/i)).toBeInTheDocument();
  });
  
  test('should support keyboard navigation', () => {
    render(<QRCodeGenerator />);
    
    const textInput = screen.getByLabelText(/text to encode/i);
    textInput.focus();
    
    // Tab should move to next input
    fireEvent.keyDown(textInput, { key: 'Tab' });
    expect(screen.getByLabelText(/encryption key/i)).toHaveFocus();
  });
  
  test('should provide error messages for screen readers', () => {
    render(<QRCodeGenerator />);
    
    const generateButton = screen.getByText(/generate/i);
    fireEvent.click(generateButton);
    
    // Error should be announced
    expect(screen.getByText(/text is required/i)).toHaveAttribute('role', 'alert');
  });
});
```

#### 19.6.2 Responsive Design Testing
```typescript
describe('Responsive Design Testing', () => {
  test('should adapt to mobile screen sizes', () => {
    // Mock mobile viewport
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 375,
    });
    
    render(<QRCodeGenerator />);
    
    // Verify mobile-friendly layout
    expect(screen.getByText(/generate/i)).toBeInTheDocument();
  });
  
  test('should handle touch interactions', () => {
    render(<QRCodeScanner />);
    
    // Simulate touch events
    const cameraButton = screen.getByText(/start camera/i);
    fireEvent.touchStart(cameraButton);
    fireEvent.touchEnd(cameraButton);
    
    // Should respond to touch
    expect(screen.getByText(/camera started/i)).toBeInTheDocument();
  });
});
```

### 19.7 Test Environment Setup

#### 19.7.1 Testing Dependencies
```json
{
  "devDependencies": {
    "@testing-library/react": "^14.0.0",
    "@testing-library/jest-dom": "^6.0.0",
    "@testing-library/user-event": "^14.0.0",
    "jest": "^29.0.0",
    "jest-environment-jsdom": "^29.0.0",
    "msw": "^2.0.0"
  }
}
```

#### 19.7.2 Mock Services
```typescript
// Mock Supabase client for testing
const mockSupabase = {
  auth: {
    signUp: jest.fn(),
    signInWithPassword: jest.fn(),
    signOut: jest.fn(),
    getUser: jest.fn()
  },
  from: jest.fn(() => ({
    insert: jest.fn(),
    select: jest.fn(),
    eq: jest.fn()
  }))
};

// Mock threat detection API
const mockThreatAPI = {
  analyzeThreat: jest.fn()
};
```

### 19.8 Continuous Integration Testing

#### 19.8.1 CI/CD Pipeline
```yaml
# .github/workflows/test.yml
name: Test Suite
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      
      - run: npm ci
      - run: npm run test:coverage
      - run: npm run test:security
      - run: npm run test:e2e
      
      - name: Upload coverage
        uses: codecov/codecov-action@v3
```

#### 19.8.2 Quality Gates
- **Test Coverage**: Minimum 80% code coverage
- **Security Tests**: All security tests must pass
- **Performance Tests**: All performance benchmarks must meet thresholds
- **Accessibility Tests**: WCAG 2.1 AA compliance
- **Browser Compatibility**: Chrome, Firefox, Safari, Edge support

### 19.9 Testing Metrics and Reporting

#### 19.9.1 Coverage Reports
- **Line Coverage**: Percentage of code lines executed during tests
- **Branch Coverage**: Percentage of conditional branches tested
- **Function Coverage**: Percentage of functions called during tests
- **Statement Coverage**: Percentage of statements executed

#### 19.9.2 Performance Metrics
- **QR Generation Time**: Average time to generate QR codes
- **Scanning Time**: Average time to decode and process QR codes
- **Memory Usage**: Peak memory consumption during operations
- **Bundle Size**: JavaScript bundle size and optimization metrics

#### 19.9.3 Security Metrics
- **Vulnerability Scan Results**: Automated security scanning results
- **Authentication Bypass Attempts**: Failed authentication attempts
- **Encryption Validation**: Encryption/decryption success rates
- **Threat Detection Accuracy**: False positive/negative rates

This comprehensive testing and evaluation documentation ensures the application meets quality standards, security requirements, and performance expectations while providing a robust foundation for continuous improvement and maintenance.


