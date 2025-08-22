export interface ThreatAnalysis {
  isSuspicious: boolean
  threatLevel: 'low' | 'medium' | 'high' | 'critical'
  description: string
  categories: string[]
  redirectChain?: string[]
  finalUrl?: string
  securityScore?: number
  recommendations?: string[]
}

export interface SecurityCheckResult {
  isSafe: boolean
  confidence: number
  threats: string[]
  warnings: string[]
}

// Enhanced URL analysis with multiple security checks
export async function analyzeURL(url: string): Promise<ThreatAnalysis> {
  try {
    // Check if it's a valid URL
    if (!isValidURL(url)) {
      return {
        isSuspicious: true,
        threatLevel: 'high',
        description: 'Invalid URL format - potential security risk',
        categories: ['malformed_url'],
        securityScore: 0,
        recommendations: ['Do not visit this URL', 'Report suspicious content']
      }
    }

    // Check for suspicious patterns
    const suspiciousPatterns = checkSuspiciousPatterns(url)
    if (suspiciousPatterns.length > 0) {
      return {
        isSuspicious: true,
        threatLevel: 'medium',
        description: `Suspicious patterns detected: ${suspiciousPatterns.join(', ')}`,
        categories: suspiciousPatterns,
        securityScore: 30,
        recommendations: ['Exercise caution', 'Verify the source before visiting']
      }
    }

    // Check for redirects and analyze final destination
    const redirectAnalysis = await analyzeRedirects(url)
    if (redirectAnalysis.isSuspicious) {
      return {
        ...redirectAnalysis,
        redirectChain: redirectAnalysis.redirectChain,
        finalUrl: redirectAnalysis.finalUrl
      }
    }

    // Check for phishing indicators
    const phishingCheck = await checkPhishingIndicators(url)
    if (phishingCheck.isSuspicious) {
      return {
        ...phishingCheck,
        securityScore: Math.max(0, phishingCheck.securityScore || 0)
      }
    }

    // Check Google Safe Browsing API (if available)
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_SAFE_BROWSING_API_KEY
    if (apiKey) {
      const safeBrowsingResult = await checkGoogleSafeBrowsing(url, apiKey)
      if (safeBrowsingResult.isSuspicious) {
        return {
          ...safeBrowsingResult,
          securityScore: Math.max(0, safeBrowsingResult.securityScore || 0)
        }
      }
    }

    // Check against known malware domains
    const malwareCheck = await checkMalwareDomains(url)
    if (malwareCheck.isSuspicious) {
      return {
        ...malwareCheck,
        securityScore: Math.max(0, malwareCheck.securityScore || 0)
      }
    }

    // If no threats detected
    return {
      isSuspicious: false,
      threatLevel: 'low',
      description: 'No threats detected - URL appears safe',
      categories: ['safe'],
      securityScore: 95,
      recommendations: ['URL appears safe to visit', 'Always remain vigilant online']
    }
  } catch (error) {
    console.error('Error analyzing URL:', error)
    return {
      isSuspicious: true,
      threatLevel: 'medium',
      description: 'Error during threat analysis - proceed with caution',
      categories: ['analysis_error'],
      securityScore: 50,
      recommendations: ['Unable to verify safety', 'Proceed with extreme caution']
    }
  }
}

// Enhanced suspicious pattern detection
function checkSuspiciousPatterns(url: string): string[] {
  const patterns: { pattern: RegExp; category: string; severity: 'low' | 'medium' | 'high' }[] = [
    // High severity patterns
    { pattern: /\.(tk|ml|ga|cf|gq|cc|xyz|top|club|site|online|tech|digital|app|dev|io|co|me|ly|sh|to|at|be|ch|de|dk|es|fi|fr|gr|hr|hu|ie|it|jp|kr|lt|lu|lv|mt|nl|no|pl|pt|ro|se|si|sk|sm|tr|ua|uk|us|va|ve|za)$/i, category: 'suspicious_tld', severity: 'high' },
    { pattern: /[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}/, category: 'ip_address', severity: 'high' },
    { pattern: /javascript:/i, category: 'javascript_protocol', severity: 'critical' },
    { pattern: /data:/i, category: 'data_protocol', severity: 'critical' },
    { pattern: /vbscript:/i, category: 'vbscript_protocol', severity: 'critical' },
    { pattern: /file:/i, category: 'file_protocol', severity: 'critical' },
    
    // Medium severity patterns
    { pattern: /bit\.ly|tinyurl|goo\.gl|t\.co|is\.gd|v\.gd|ow\.ly|su\.pr|twurl\.nl|snipurl\.com|short\.to|BudURL\.com|ping\.fm/i, category: 'url_shortener', severity: 'medium' },
    { pattern: /[^\x00-\x7F]/, category: 'unicode_characters', severity: 'medium' },
    { pattern: /@/, category: 'email_in_url', severity: 'medium' },
    { pattern: /\.(exe|bat|cmd|com|pif|scr|vbs|js|jar|msi|dmg|pkg|deb|rpm|apk)$/i, category: 'executable_file', severity: 'high' },
    
    // Low severity patterns (still suspicious)
    { pattern: /www\d+/, category: 'numbered_subdomain', severity: 'low' },
    { pattern: /[a-z]{1,2}\d{2,}/, category: 'random_subdomain', severity: 'low' },
    { pattern: /\d{4,}/, category: 'excessive_numbers', severity: 'low' }
  ]

  const detectedCategories: string[] = []
  
  patterns.forEach(({ pattern, category, severity }) => {
    if (pattern.test(url)) {
      detectedCategories.push(`${category}_${severity}`)
    }
  })

  return detectedCategories
}

// Analyze URL redirects to detect potential threats
async function analyzeRedirects(url: string): Promise<ThreatAnalysis> {
  try {
    const redirectChain: string[] = [url]
    let currentUrl = url
    let redirectCount = 0
    const maxRedirects = 5

    while (redirectCount < maxRedirects) {
      try {
        const response = await fetch(currentUrl, {
          method: 'HEAD',
          redirect: 'manual',
          signal: AbortSignal.timeout(10000) // 10 second timeout
        })

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location')
          if (location) {
            redirectCount++
            redirectChain.push(location)
            currentUrl = location
            
            // Check if redirect goes to suspicious domain
            if (isSuspiciousRedirect(url, location)) {
              return {
                isSuspicious: true,
                threatLevel: 'high',
                description: `Suspicious redirect detected: ${url} → ${location}`,
                categories: ['suspicious_redirect', 'domain_switch'],
                redirectChain,
                finalUrl: location,
                securityScore: 20,
                recommendations: ['Do not follow this redirect', 'Original and final domains differ significantly']
              }
            }
          } else {
            break
          }
        } else {
          break
        }
      } catch (error) {
        // If we can't follow redirects, analyze the original URL more carefully
        break
      }
    }

    // Check for excessive redirects
    if (redirectCount >= maxRedirects) {
      return {
        isSuspicious: true,
        threatLevel: 'medium',
        description: `Excessive redirects detected (${redirectCount} redirects)`,
        categories: ['excessive_redirects'],
        redirectChain,
        finalUrl: currentUrl,
        securityScore: 40,
        recommendations: ['Too many redirects may indicate malicious behavior', 'Proceed with caution']
      }
    }

    // Check if final destination differs significantly from original
    if (redirectCount > 0 && isSuspiciousRedirect(url, currentUrl)) {
      return {
        isSuspicious: true,
        threatLevel: 'medium',
        description: `Redirect leads to different domain type: ${url} → ${currentUrl}`,
        categories: ['domain_switch'],
        redirectChain,
        finalUrl: currentUrl,
        securityScore: 50,
        recommendations: ['Verify the final destination', 'Domain change may indicate phishing']
      }
    }

    return {
      isSuspicious: false,
      threatLevel: 'low',
      description: 'No suspicious redirects detected',
      categories: ['safe_redirects'],
      redirectChain,
      finalUrl: currentUrl,
      securityScore: 80
    }
  } catch (error) {
    console.error('Error analyzing redirects:', error)
    return {
      isSuspicious: true,
      threatLevel: 'medium',
      description: 'Unable to analyze redirects - proceed with caution',
      categories: ['redirect_analysis_failed'],
      securityScore: 50,
      recommendations: ['Unable to verify redirect safety', 'Proceed with extreme caution']
    }
  }
}

// Check if a redirect is suspicious
function isSuspiciousRedirect(originalUrl: string, redirectUrl: string): boolean {
  try {
    const original = new URL(originalUrl)
    const redirect = new URL(redirectUrl)
    
    // Check if TLD changed
    if (original.hostname.split('.').pop() !== redirect.hostname.split('.').pop()) {
      return true
    }
    
    // Check if domain changed significantly
    const originalDomain = original.hostname.split('.').slice(-2).join('.')
    const redirectDomain = redirect.hostname.split('.').slice(-2).join('.')
    
    if (originalDomain !== redirectDomain) {
      return true
    }
    
    // Check if protocol changed from HTTPS to HTTP
    if (original.protocol === 'https:' && redirect.protocol === 'http:') {
      return true
    }
    
    return false
  } catch {
    return true
  }
}

// Enhanced phishing detection
async function checkPhishingIndicators(url: string): Promise<ThreatAnalysis> {
  try {
    const urlObj = new URL(url)
    const hostname = urlObj.hostname.toLowerCase()
    
    // Check for common phishing indicators
    const phishingIndicators: string[] = []
    
    // Check for brand impersonation
    const brandNames = ['google', 'facebook', 'amazon', 'paypal', 'apple', 'microsoft', 'netflix', 'spotify', 'instagram', 'twitter', 'linkedin', 'github', 'dropbox', 'slack', 'discord', 'zoom', 'teams', 'outlook', 'gmail', 'yahoo', 'hotmail']
    
    brandNames.forEach(brand => {
      if (hostname.includes(brand) && !isOfficialDomain(hostname, brand)) {
        phishingIndicators.push(`brand_impersonation_${brand}`)
      }
    })
    
    // Check for suspicious subdomains
    if (hostname.includes('secure') || hostname.includes('login') || hostname.includes('signin') || hostname.includes('verify')) {
      if (!isOfficialDomain(hostname, brandNames.find(brand => hostname.includes(brand)) || '')) {
        phishingIndicators.push('suspicious_subdomain')
      }
    }
    
    // Check for typosquatting
    const typosquattingScore = calculateTyposquattingScore(hostname)
    if (typosquattingScore > 0.7) {
      phishingIndicators.push('typosquatting')
    }
    
    if (phishingIndicators.length > 0) {
      return {
        isSuspicious: true,
        threatLevel: 'high',
        description: `Phishing indicators detected: ${phishingIndicators.join(', ')}`,
        categories: ['phishing', ...phishingIndicators],
        securityScore: Math.max(0, 100 - (phishingIndicators.length * 20)),
        recommendations: ['This URL may be a phishing attempt', 'Do not enter personal information', 'Verify the official website']
      }
    }
    
    return {
      isSuspicious: false,
      threatLevel: 'low',
      description: 'No phishing indicators detected',
      categories: ['safe'],
      securityScore: 90
    }
  } catch (error) {
    console.error('Error checking phishing indicators:', error)
    return {
      isSuspicious: true,
      threatLevel: 'medium',
      description: 'Unable to check for phishing indicators',
      categories: ['phishing_check_failed'],
      securityScore: 50
    }
  }
}

// Check if domain is official
function isOfficialDomain(hostname: string, brand: string): boolean {
  if (!brand) return false
  
  const officialDomains: { [key: string]: string[] } = {
    'google': ['google.com', 'google.co.uk', 'google.de', 'google.fr', 'google.it', 'google.es', 'google.ca', 'google.com.au'],
    'facebook': ['facebook.com', 'fb.com'],
    'amazon': ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.fr', 'amazon.it', 'amazon.es', 'amazon.ca', 'amazon.com.au'],
    'paypal': ['paypal.com', 'paypal.co.uk', 'paypal.de', 'paypal.fr', 'paypal.it', 'paypal.es', 'paypal.ca', 'paypal.com.au'],
    'apple': ['apple.com', 'apple.co.uk', 'apple.de', 'apple.fr', 'apple.it', 'apple.es', 'apple.ca', 'apple.com.au']
  }
  
  const official = officialDomains[brand] || []
  return official.some(domain => hostname === domain || hostname.endsWith('.' + domain))
}

// Calculate typosquatting score using Levenshtein distance
function calculateTyposquattingScore(hostname: string): number {
  const brandNames = ['google', 'facebook', 'amazon', 'paypal', 'apple', 'microsoft', 'netflix', 'spotify', 'instagram', 'twitter', 'linkedin', 'github', 'dropbox', 'slack', 'discord', 'zoom', 'teams', 'outlook', 'gmail', 'yahoo', 'hotmail']
  
  let minDistance = Infinity
  let bestMatch = ''
  
  brandNames.forEach(brand => {
    if (hostname.includes(brand)) {
      const distance = levenshteinDistance(hostname, brand)
      if (distance < minDistance) {
        minDistance = distance
        bestMatch = brand
      }
    }
  })
  
  if (bestMatch) {
    const maxLength = Math.max(hostname.length, bestMatch.length)
    return 1 - (minDistance / maxLength)
  }
  
  return 0
}

// Levenshtein distance algorithm
function levenshteinDistance(str1: string, str2: string): number {
  const matrix = Array(str2.length + 1).fill(null).map(() => Array(str1.length + 1).fill(null))
  
  for (let i = 0; i <= str1.length; i++) matrix[0][i] = i
  for (let j = 0; j <= str2.length; j++) matrix[j][0] = j
  
  for (let j = 1; j <= str2.length; j++) {
    for (let i = 1; i <= str1.length; i++) {
      const indicator = str1[i - 1] === str2[j - 1] ? 0 : 1
      matrix[j][i] = Math.min(
        matrix[j][i - 1] + 1,
        matrix[j - 1][i] + 1,
        matrix[j - 1][i - 1] + indicator
      )
    }
  }
  
  return matrix[str2.length][str1.length]
}

// Check against known malware domains
async function checkMalwareDomains(url: string): Promise<ThreatAnalysis> {
  try {
    const urlObj = new URL(url)
    const hostname = urlObj.hostname.toLowerCase()
    
    // This would typically integrate with a malware domain database
    // For now, we'll check against some known patterns
    const malwarePatterns = [
      /malware/i,
      /virus/i,
      /trojan/i,
      /spyware/i,
      /adware/i,
      /ransomware/i,
      /botnet/i,
      /crypto/i,
      /mining/i,
      /scam/i,
      /fake/i,
      /phish/i
    ]
    
    for (const pattern of malwarePatterns) {
      if (pattern.test(hostname)) {
        return {
          isSuspicious: true,
          threatLevel: 'critical',
          description: 'URL contains suspicious keywords associated with malware',
          categories: ['malware_keywords', 'suspicious_content'],
          securityScore: 0,
          recommendations: ['Do not visit this URL', 'Report to security team', 'This appears to be malicious']
        }
      }
    }
    
    return {
      isSuspicious: false,
      threatLevel: 'low',
      description: 'No malware indicators detected',
      categories: ['safe'],
      securityScore: 85
    }
  } catch (error) {
    console.error('Error checking malware domains:', error)
    return {
      isSuspicious: true,
      threatLevel: 'medium',
      description: 'Unable to check for malware indicators',
      categories: ['malware_check_failed'],
      securityScore: 50
    }
  }
}

// Enhanced Google Safe Browsing check
async function checkGoogleSafeBrowsing(url: string, apiKey: string): Promise<ThreatAnalysis> {
  try {
    const response = await fetch(`https://safebrowsing.googleapis.com/v4/threatMatches:find?key=${apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        client: {
          clientId: 'iamgod-qr-app',
          clientVersion: '1.0.0'
        },
        threatInfo: {
          threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION', 'THREAT_TYPE_UNSPECIFIED'],
          platformTypes: ['ANY_PLATFORM'],
          threatEntryTypes: ['URL'],
          threatEntries: [{ url }]
        }
      })
    })

    if (!response.ok) {
      throw new Error(`Safe Browsing API error: ${response.status}`)
    }

    const data = await response.json()
    
    if (data.matches && data.matches.length > 0) {
      const threats = data.matches.map((match: any) => match.threatType)
      const threatLevel = threats.includes('MALWARE') || threats.includes('SOCIAL_ENGINEERING') ? 'critical' : 'high'
      
      return {
        isSuspicious: true,
        threatLevel,
        description: `Threat detected by Google Safe Browsing: ${threats.join(', ')}`,
        categories: threats,
        securityScore: 0,
        recommendations: ['This URL is flagged as dangerous by Google', 'Do not visit under any circumstances', 'Report to security team']
      }
    }

    return {
      isSuspicious: false,
      threatLevel: 'low',
      description: 'No threats detected by Google Safe Browsing',
      categories: ['safe'],
      securityScore: 95
    }
  } catch (error) {
    console.error('Google Safe Browsing API error:', error)
    return {
      isSuspicious: false,
      threatLevel: 'low',
      description: 'Safe Browsing API unavailable',
      categories: ['api_unavailable'],
      securityScore: 70
    }
  }
}

// Comprehensive security check for files
export async function analyzeFile(file: File): Promise<SecurityCheckResult> {
  const threats: string[] = []
  const warnings: string[] = []
  let confidence = 100

  // Check file size
  if (file.size > 50 * 1024 * 1024) { // 50MB
    threats.push('File too large')
    confidence -= 30
  }

  // Check file type
  const dangerousTypes = [
    'application/x-executable',
    'application/x-msdownload',
    'application/x-msi',
    'application/x-dosexec',
    'application/x-msdos-program',
    'application/x-msi-installer',
    'application/x-apple-diskimage',
    'application/x-debian-package',
    'application/x-redhat-package-manager',
    'application/x-rpm',
    'application/x-android-package-archive'
  ]

  if (dangerousTypes.includes(file.type)) {
    threats.push('Potentially dangerous file type')
    confidence -= 50
  }

  // Check file extension
  const dangerousExtensions = ['.exe', '.bat', '.cmd', '.com', '.pif', '.scr', '.vbs', '.js', '.jar', '.msi', '.dmg', '.pkg', '.deb', '.rpm', '.apk']
  const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase()
  
  if (dangerousExtensions.includes(fileExtension)) {
    threats.push('Dangerous file extension')
    confidence -= 60
  }

  // Check for double extensions (e.g., document.pdf.exe)
  if (file.name.split('.').length > 2) {
    const lastTwoExtensions = file.name.split('.').slice(-2).map(ext => '.' + ext.toLowerCase()).join('')
    if (dangerousExtensions.some(ext => lastTwoExtensions.endsWith(ext))) {
      threats.push('Hidden dangerous extension')
      confidence -= 70
    }
  }

  // Check file name for suspicious patterns
  const suspiciousPatterns = [
    /\.(exe|bat|cmd|com|pif|scr|vbs|js|jar|msi|dmg|pkg|deb|rpm|apk)$/i,
    /(virus|malware|trojan|spyware|adware|ransomware|botnet|crypto|mining|scam|fake|phish)/i,
    /(password|login|credential|bank|paypal|amazon|google|facebook|apple|microsoft)/i
  ]

  suspiciousPatterns.forEach(pattern => {
    if (pattern.test(file.name)) {
      warnings.push('Suspicious filename detected')
      confidence -= 20
    }
  })

  return {
    isSafe: confidence > 50,
    confidence: Math.max(0, confidence),
    threats,
    warnings
  }
}

function isValidURL(url: string): boolean {
  try {
    new URL(url)
    return true
  } catch {
    return false
  }
}
