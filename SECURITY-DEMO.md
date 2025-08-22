# Security Features Demo Guide

This guide demonstrates how to test the enhanced security features of your QR code scanner.

## 🧪 Testing the Threat Detection System

### 1. Safe URL Examples

Test with these known-safe URLs to see the system working correctly:

```
✅ Safe URLs (should show 80-100% security score):
- https://www.google.com
- https://www.github.com
- https://www.stackoverflow.com
- https://www.wikipedia.org
```

### 2. Suspicious URL Examples

Test with these suspicious patterns (use at your own risk):

```
⚠️ Suspicious URLs (should trigger warnings):
- http://malware.example.com (HTTP protocol)
- https://bit.ly/suspicious (URL shortener)
- https://www.google-secure-login.tk (Free domain + brand impersonation)
- https://192.168.1.1 (IP address)
- javascript:alert('test') (Dangerous protocol)
```

### 3. Phishing Detection Examples

Test phishing detection with these patterns:

```
🚨 Phishing Examples:
- https://g00gle.com (typosquatting)
- https://secure-facebook-login.xyz (brand impersonation)
- https://paypa1.com (character substitution)
- https://amaz0n-secure.tk (brand + free domain)
```

## 🔍 Testing File Security

### 1. Safe File Types

Upload these safe image files:
- `qr-code.png` - Standard QR code image
- `document.jpg` - Regular image file
- `scan.webp` - Modern image format

### 2. Suspicious File Types

Test with these files (create test files):
- `document.pdf.exe` - Hidden dangerous extension
- `virus.bat` - Dangerous file type
- `malware.js` - Script file
- `large-image.png` - File over 50MB (if possible)

## 📱 Step-by-Step Testing

### Test 1: Basic Security Scanning

1. **Open the scanner** at `/scan`
2. **Choose "File Upload"** method
3. **Upload a safe QR code image**
4. **Scan a safe URL** (e.g., https://www.google.com)
5. **Verify results** show high security score

### Test 2: Threat Detection

1. **Generate a QR code** with a suspicious URL
2. **Scan it** using the scanner
3. **Check threat analysis** shows warnings
4. **Verify security score** is low
5. **Review recommendations** provided

### Test 3: File Security

1. **Try uploading** different file types
2. **Check security analysis** for each file
3. **Verify warnings** for dangerous files
4. **Test file size limits**

### Test 4: Redirect Analysis

1. **Create a QR code** with a URL that redirects
2. **Scan and analyze** the redirect chain
3. **Check if suspicious redirects** are detected
4. **Verify final destination** analysis

## 🎯 Expected Results

### Safe Content
```
✅ Security Score: 95%
✅ Threat Level: LOW
✅ No threats detected
✅ Safe to proceed
```

### Suspicious Content
```
⚠️ Security Score: 25%
🚨 Threat Level: CRITICAL
❌ Multiple threats detected:
   - Suspicious redirect chain
   - Brand impersonation
   - Free domain usage
```

### File Security
```
📁 File: document.pdf.exe
⚠️ Security Score: 30%
❌ Threats: Hidden dangerous extension
❌ Warnings: Suspicious filename
```

## 🚨 Testing Threat Alerts

### 1. Trigger a Critical Alert

1. **Scan a highly suspicious URL**
2. **Verify red alert banner** appears
3. **Check threat details** are displayed
4. **Test "Report Threat"** button
5. **Verify "Acknowledge Alert"** works

### 2. Test Different Threat Levels

- **Low**: Should show green indicators
- **Medium**: Should show yellow warnings
- **High**: Should show orange alerts
- **Critical**: Should show red alerts with full details

## 🔧 Advanced Testing

### 1. Test Google Safe Browsing Integration

1. **Get a Google Safe Browsing API key**
2. **Add it to your .env.local file**
3. **Test with known malicious URLs**
4. **Verify API integration** works

### 2. Test Custom Threat Patterns

1. **Modify threatDetection.ts**
2. **Add custom patterns**
3. **Test with custom URLs**
4. **Verify custom detection** works

### 3. Test Performance

1. **Test with large files**
2. **Test with complex URLs**
3. **Monitor response times**
4. **Check error handling**

## 📊 Monitoring Results

### Check Console Logs

Look for these log messages:
```
✅ Security analysis completed
⚠️ Threat detected: [description]
🚨 Critical threat: [details]
❌ Analysis failed: [error]
```

### Check Network Tab

Monitor API calls:
- Google Safe Browsing API requests
- Redirect analysis requests
- File upload processing

### Check Database

If using Supabase, verify:
- Threat logs are created
- Scan records are stored
- User activity is tracked

## 🆘 Troubleshooting

### Common Issues

1. **Threat detection not working**
   - Check API keys
   - Verify environment variables
   - Check console for errors

2. **False positives**
   - Adjust pattern sensitivity
   - Whitelist legitimate domains
   - Review threat categories

3. **Performance issues**
   - Reduce redirect limits
   - Implement caching
   - Use async processing

### Debug Mode

Enable debug logging:
```env
NEXT_PUBLIC_DEBUG_SECURITY=true
```

### Mock Mode

Test without API calls:
```env
NEXT_PUBLIC_MOCK_THREAT_DETECTION=true
```

## 📈 Performance Metrics

### Track These Metrics

- **Threat Detection Rate**: % of scans with threats
- **False Positive Rate**: Incorrect classifications
- **Response Time**: Average analysis time
- **API Success Rate**: Successful external API calls
- **User Response Rate**: How users react to warnings

### Example Metrics Dashboard

```sql
-- Threat detection rate
SELECT 
  COUNT(CASE WHEN is_suspicious THEN 1 END) * 100.0 / COUNT(*) as threat_rate
FROM qr_scans;

-- Top threat types
SELECT threat_type, COUNT(*) 
FROM threat_logs 
GROUP BY threat_type 
ORDER BY COUNT(*) DESC;
```

## 🎉 Success Criteria

### Security Features Working

✅ **URL Analysis**: Detects suspicious patterns
✅ **Phishing Detection**: Identifies brand impersonation
✅ **Redirect Analysis**: Follows and analyzes chains
✅ **File Security**: Validates uploads
✅ **Threat Alerts**: Shows appropriate warnings
✅ **Security Scoring**: Provides numerical assessment
✅ **Recommendations**: Gives actionable advice

### User Experience

✅ **Clear Warnings**: Easy to understand alerts
✅ **Actionable Advice**: Users know what to do
✅ **Visual Indicators**: Color-coded threat levels
✅ **Detailed Information**: Comprehensive threat details
✅ **Easy Reporting**: Simple threat reporting process

---

**Remember**: Always test in a safe environment. Never scan actual malicious URLs on production systems.
