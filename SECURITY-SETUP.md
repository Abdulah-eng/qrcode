# Security Setup Guide for Secure QR Code Scanner

This guide explains how to set up and configure the advanced security features in your QR code scanner application.

## 🚨 Enhanced Security Features

### 1. Real-time Threat Detection
- **URL Analysis**: Comprehensive scanning of URLs for malicious content
- **Redirect Detection**: Identifies suspicious redirect chains
- **Phishing Detection**: Detects brand impersonation and typosquatting
- **Malware Domain Checking**: Scans against known malicious patterns
- **Google Safe Browsing Integration**: Real-time threat database checking

### 2. File Security Analysis
- **File Type Validation**: Checks for dangerous file types and extensions
- **Size Limits**: Prevents oversized file uploads
- **Pattern Detection**: Identifies suspicious filenames and hidden extensions
- **Security Scoring**: Provides confidence levels for file safety

### 3. Advanced URL Security
- **Protocol Validation**: Blocks dangerous protocols (javascript:, data:, file:)
- **Domain Analysis**: Checks for suspicious TLDs and subdomains
- **IP Address Detection**: Identifies direct IP-based URLs
- **Unicode Character Detection**: Finds potential homograph attacks

## 🔧 Configuration

### Environment Variables

Create a `.env.local` file in your project root:

```bash
# Google Safe Browsing API (Recommended)
NEXT_PUBLIC_GOOGLE_SAFE_BROWSING_API_KEY=your_api_key_here

# Supabase Configuration (if using database logging)
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key

# Optional: Custom threat detection settings
NEXT_PUBLIC_MAX_FILE_SIZE_MB=10
NEXT_PUBLIC_MAX_REDIRECTS=5
NEXT_PUBLIC_ANALYSIS_TIMEOUT_MS=10000
```

### Google Safe Browsing API Setup

1. **Get API Key**:
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project or select existing one
   - Enable the "Safe Browsing API"
   - Create credentials (API Key)
   - Copy the API key to your `.env.local` file

2. **API Quotas**:
   - Free tier: 10,000 requests/day
   - Paid tier: $0.0004 per 1,000 requests

### Supabase Database Setup (Optional)

If you want to log threats and scans:

```sql
-- Create tables for threat logging
CREATE TABLE IF NOT EXISTS threat_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  threat_type TEXT NOT NULL,
  threat_level TEXT NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'detected',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS qr_scans (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  qr_data TEXT,
  decrypted_data TEXT,
  is_suspicious BOOLEAN DEFAULT FALSE,
  threat_level TEXT DEFAULT 'low',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

## 🛡️ Security Features Explained

### 1. URL Threat Detection

#### Suspicious Pattern Detection
- **Free Domains**: `.tk`, `.ml`, `.ga`, `.cf`, `.gq`, `.cc`, `.xyz`
- **IP Addresses**: Direct IP-based URLs
- **Dangerous Protocols**: `javascript:`, `data:`, `file:`, `vbscript:`
- **URL Shorteners**: `bit.ly`, `tinyurl`, `goo.gl`, `t.co`

#### Phishing Detection
- **Brand Impersonation**: Detects fake versions of popular brands
- **Typosquatting**: Identifies misspelled domain names
- **Suspicious Subdomains**: `secure-`, `login-`, `verify-`

#### Redirect Analysis
- **Chain Detection**: Follows redirect chains up to 5 hops
- **Domain Switching**: Alerts when final destination differs significantly
- **Protocol Downgrading**: Warns about HTTPS → HTTP redirects

### 2. File Security Analysis

#### Dangerous File Types
- **Executables**: `.exe`, `.bat`, `.cmd`, `.com`, `.pif`, `.scr`
- **Scripts**: `.vbs`, `.js`, `.jar`
- **Installers**: `.msi`, `.dmg`, `.pkg`, `.deb`, `.rpm`, `.apk`

#### Security Checks
- **File Size**: Maximum 50MB for security analysis
- **Double Extensions**: Detects hidden dangerous extensions
- **Filename Patterns**: Identifies suspicious naming conventions

### 3. Security Scoring System

#### Threat Levels
- **Low (Green)**: 80-100% - Safe to proceed
- **Medium (Yellow)**: 60-79% - Exercise caution
- **High (Orange)**: 40-59% - High risk, avoid
- **Critical (Red)**: 0-39% - Extremely dangerous

#### Score Calculation
- Base score: 100 points
- Deductions for each threat detected
- Bonus points for verified safe domains
- Penalties for suspicious patterns

## 📱 Usage Examples

### Scanning a Safe QR Code
```
✅ Security Score: 95%
✅ Threat Level: LOW
✅ No threats detected
✅ Safe to visit
```

### Scanning a Suspicious QR Code
```
⚠️ Security Score: 25%
🚨 Threat Level: CRITICAL
❌ Multiple threats detected:
   - Suspicious redirect chain
   - Brand impersonation
   - Free domain usage
```

### File Upload Security
```
📁 File: document.pdf.exe
⚠️ Security Score: 30%
❌ Threats: Hidden dangerous extension
❌ Warnings: Suspicious filename
```

## 🔍 Customization

### Adding Custom Threat Patterns

Edit `src/lib/threatDetection.ts`:

```typescript
// Add custom suspicious patterns
const customPatterns = [
  { pattern: /your-custom-pattern/i, category: 'custom_threat', severity: 'high' }
];

// Add custom brand names for phishing detection
const customBrands = ['yourbrand', 'yourcompany'];
```

### Adjusting Security Thresholds

```typescript
// Modify security score thresholds
const SECURITY_THRESHOLDS = {
  LOW: 80,
  MEDIUM: 60,
  HIGH: 40,
  CRITICAL: 0
};

// Adjust redirect limits
const MAX_REDIRECTS = 3; // More restrictive
const ANALYSIS_TIMEOUT = 15000; // Longer timeout
```

## 🚨 Incident Response

### When Threats Are Detected

1. **Immediate Actions**:
   - Display security alert
   - Block access to dangerous URLs
   - Log threat details
   - Provide user recommendations

2. **Reporting**:
   - Report to security team
   - Submit to threat databases
   - Notify relevant authorities

3. **User Education**:
   - Explain the threat
   - Provide safety tips
   - Suggest alternatives

### Threat Categories

- **Malware**: Viruses, trojans, spyware
- **Phishing**: Fake login pages, credential theft
- **Social Engineering**: Manipulative content
- **Unwanted Software**: Adware, bloatware
- **Potentially Harmful**: Suspicious but unconfirmed

## 🔐 Best Practices

### For Users
- Always verify QR code sources
- Be cautious of public QR codes
- Check URLs before visiting
- Never enter personal information on suspicious sites
- Report suspicious content

### For Developers
- Keep threat databases updated
- Monitor API usage and costs
- Implement rate limiting
- Log security events
- Regular security audits

### For Administrators
- Monitor threat logs
- Update security rules
- Train users on security
- Maintain incident response procedures

## 📊 Monitoring and Analytics

### Key Metrics to Track
- **Threat Detection Rate**: Percentage of scans with threats
- **False Positive Rate**: Incorrect threat classifications
- **User Response Rate**: How users react to warnings
- **API Performance**: Response times and success rates

### Log Analysis
```sql
-- Top threat types
SELECT threat_type, COUNT(*) as count
FROM threat_logs
GROUP BY threat_type
ORDER BY count DESC;

-- Threat trends over time
SELECT DATE(created_at), COUNT(*) as threats
FROM threat_logs
GROUP BY DATE(created_at)
ORDER BY DATE(created_at);
```

## 🆘 Troubleshooting

### Common Issues

1. **Google Safe Browsing API Errors**:
   - Check API key validity
   - Verify API quotas
   - Check network connectivity

2. **False Positives**:
   - Adjust pattern sensitivity
   - Whitelist legitimate domains
   - Review threat categories

3. **Performance Issues**:
   - Reduce redirect limits
   - Implement caching
   - Use async processing

### Support Resources
- [Google Safe Browsing Documentation](https://developers.google.com/safe-browsing)
- [OWASP Security Guidelines](https://owasp.org/)
- [Phishing Database](https://www.phishtank.com/)

## 🔄 Updates and Maintenance

### Regular Tasks
- **Weekly**: Review threat logs and patterns
- **Monthly**: Update threat databases
- **Quarterly**: Security audit and rule review
- **Annually**: Full security assessment

### Version Updates
- Monitor security library updates
- Test new threat detection features
- Update user documentation
- Train users on new features

---

**Remember**: Security is an ongoing process. Stay vigilant, keep systems updated, and always prioritize user safety.
