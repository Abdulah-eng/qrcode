export interface ThreatAnalysis {
  isSuspicious: boolean
  threatLevel: 'low' | 'medium' | 'high' | 'critical'
  description: string
  categories: string[]
}

export async function analyzeURL(url: string): Promise<ThreatAnalysis> {
  try {
    // Check if it's a valid URL
    if (!isValidURL(url)) {
      return {
        isSuspicious: true,
        threatLevel: 'high',
        description: 'Invalid URL format',
        categories: ['malformed_url']
      }
    }

    // Check for suspicious patterns
    const suspiciousPatterns = checkSuspiciousPatterns(url)
    if (suspiciousPatterns.length > 0) {
      return {
        isSuspicious: true,
        threatLevel: 'medium',
        description: `Suspicious patterns detected: ${suspiciousPatterns.join(', ')}`,
        categories: suspiciousPatterns
      }
    }

    // Check Google Safe Browsing API (if available)
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_SAFE_BROWSING_API_KEY
    if (apiKey) {
      const safeBrowsingResult = await checkGoogleSafeBrowsing(url, apiKey)
      if (safeBrowsingResult.isSuspicious) {
        return safeBrowsingResult
      }
    }

    // If no threats detected
    return {
      isSuspicious: false,
      threatLevel: 'low',
      description: 'No threats detected',
      categories: ['safe']
    }
  } catch (error) {
    console.error('Error analyzing URL:', error)
    return {
      isSuspicious: true,
      threatLevel: 'medium',
      description: 'Error during threat analysis',
      categories: ['analysis_error']
    }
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

function checkSuspiciousPatterns(url: string): string[] {
  const patterns: { pattern: RegExp; category: string }[] = [
    { pattern: /\.(tk|ml|ga|cf|gq)$/i, category: 'free_domain' },
    { pattern: /[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}/, category: 'ip_address' },
    { pattern: /bit\.ly|tinyurl|goo\.gl|t\.co/i, category: 'url_shortener' },
    { pattern: /[^\x00-\x7F]/, category: 'unicode_characters' },
    { pattern: /@/, category: 'email_in_url' },
    { pattern: /javascript:/i, category: 'javascript_protocol' },
    { pattern: /data:/i, category: 'data_protocol' }
  ]

  const detectedCategories: string[] = []
  
  patterns.forEach(({ pattern, category }) => {
    if (pattern.test(url)) {
      detectedCategories.push(category)
    }
  })

  return detectedCategories
}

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
          threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'],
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
      return {
        isSuspicious: true,
        threatLevel: 'critical',
        description: `Threat detected by Google Safe Browsing: ${threats.join(', ')}`,
        categories: threats
      }
    }

    return {
      isSuspicious: false,
      threatLevel: 'low',
      description: 'No threats detected by Google Safe Browsing',
      categories: ['safe']
    }
  } catch (error) {
    console.error('Google Safe Browsing API error:', error)
    // Return safe if API fails
    return {
      isSuspicious: false,
      threatLevel: 'low',
      description: 'Safe Browsing API unavailable',
      categories: ['api_unavailable']
    }
  }
}
