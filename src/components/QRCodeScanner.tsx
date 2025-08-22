'use client'

import { useState, useRef, useEffect } from 'react'
import { Html5QrcodeScanner, Html5Qrcode } from 'html5-qrcode'
import { decryptData } from '@/lib/encryption'
import { analyzeURL, analyzeFile, ThreatAnalysis, SecurityCheckResult } from '@/lib/threatDetection'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Camera, Upload, AlertTriangle, CheckCircle, Shield, Download, ShieldCheck, Info, XCircle, AlertCircle } from 'lucide-react'

interface QRCodeScannerProps {
  onScanComplete: () => void
}

interface ScannedData {
  encryptedData?: string
  algorithm?: string
  iv?: string
  plainText?: string
  metadata?: {
    filename?: string
    mimeType?: string
    size?: number
  }
}

export default function QRCodeScanner({ onScanComplete }: QRCodeScannerProps) {
  const { user } = useAuth()
  const [scanning, setScanning] = useState(false)
  const [scannedData, setScannedData] = useState<ScannedData | null>(null)
  const [decryptedData, setDecryptedData] = useState<string>('')
  const [threatAnalysis, setThreatAnalysis] = useState<ThreatAnalysis | null>(null)
  const [fileSecurityCheck, setFileSecurityCheck] = useState<SecurityCheckResult | null>(null)
  const [showThreatAlert, setShowThreatAlert] = useState(false)
  const [scanMethod, setScanMethod] = useState<'camera' | 'file'>('camera')
  const [scanError, setScanError] = useState<string>('')
  const [fileProcessing, setFileProcessing] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const scannerRef = useRef<Html5QrcodeScanner | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear()
      }
    }
  }, [])

  // Cleanup file preview URL when selectedFile changes
  useEffect(() => {
    return () => {
      // This will be handled by the browser automatically when the component unmounts
      // But we can add additional cleanup if needed
    }
  }, [selectedFile])

  const startCameraScan = () => {
    if (scannerRef.current) {
      scannerRef.current.clear()
    }

    scannerRef.current = new Html5QrcodeScanner(
      'qr-reader',
      {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0,
      },
      false
    )

    scannerRef.current.render(onScanSuccess, onScanError)
    setScanning(true)
    setScanError('') // Clear any previous scan errors
  }

  const stopCameraScan = () => {
    if (scannerRef.current) {
      scannerRef.current.clear()
      scannerRef.current = null
    }
    setScanning(false)
  }

  const onScanSuccess = async (decodedText: string) => {
    try {
      stopCameraScan()
      await processScannedData(decodedText)
    } catch (error) {
      console.error('Error processing scanned data:', error)
    }
  }

  const onScanError = (error: Error | string) => {
    // Handle scan errors silently
    console.log('Scan error:', error)
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    // Store the selected file for preview
    setSelectedFile(file)

    // Perform security check on the file first
    const securityResult = await analyzeFile(file)
    setFileSecurityCheck(securityResult)

    // If file is not safe, show warning but allow user to proceed
    if (!securityResult.isSafe) {
      setScanError(`⚠️ Security Warning: ${securityResult.threats.join(', ')}. Proceed with extreme caution.`)
    } else {
      setScanError('') // Clear any previous errors
    }

    // Check if it's an image file
    if (!file.type.startsWith('image/')) {
      setScanError('Please select an image file (PNG, JPG, JPEG, GIF, BMP, or WebP)')
      return
    }

    // Check file size (limit to 10MB for scanning)
    if (file.size > 10 * 1024 * 1024) {
      setScanError('Image file is too large. Please select an image under 10MB for scanning.')
      return
    }

    // Additional validation for supported formats
    const supportedFormats = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/bmp', 'image/webp']
    if (!supportedFormats.includes(file.type)) {
      setScanError(`Unsupported image format: ${file.type}. Please use PNG, JPG, JPEG, GIF, BMP, or WebP.`)
      return
    }

    try {
      setFileProcessing(true)
      
      console.log('Processing image file:', {
        name: file.name,
        type: file.type,
        size: file.size,
        lastModified: new Date(file.lastModified).toISOString()
      })
      
      // Try scanning with multiple approaches
      let decodedText: string | null = null
      let lastError: unknown = null
      
      // Approach 1: Direct file scanning
      try {
        decodedText = await scanFileDirectly(file)
      } catch (error) {
        console.log('Direct scanning failed, trying alternative method:', error)
        lastError = error
      }
      
      // Approach 2: Alternative scanning method if first fails
      if (!decodedText) {
        try {
          decodedText = await scanFileAlternative(file)
        } catch (error) {
          console.log('Alternative scanning also failed:', error)
          lastError = error
        }
      }
      
      if (decodedText) {
        console.log('Successfully decoded QR code:', decodedText)
        await processScannedData(decodedText)
      } else {
        // Handle the error based on what we know
        handleScanError(lastError)
      }
      
    } catch (error) {
      console.error('Error processing image file:', error)
      setScanError('Error processing image file. Please try again or use a different image.')
    } finally {
      setFileProcessing(false)
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  // Direct file scanning method
  const scanFileDirectly = async (file: File): Promise<string> => {
    // Create a unique ID for the temporary container
    const tempId = `temp-qr-reader-${Date.now()}`
    
    // Create a temporary container for file scanning
    const tempContainer = document.createElement('div')
    tempContainer.id = tempId
    tempContainer.style.position = 'absolute'
    tempContainer.style.left = '-9999px'
    tempContainer.style.top = '-9999px'
    tempContainer.style.width = '1px'
    tempContainer.style.height = '1px'
    tempContainer.style.overflow = 'hidden'
    document.body.appendChild(tempContainer)
    
    try {
      // Create a new Html5Qrcode instance for file scanning
      const html5QrCode = new Html5Qrcode(tempId)
      
      // Scan the file for QR codes
      const decodedText = await html5QrCode.scanFile(file, true)
      
      // Clean up
      html5QrCode.clear()
      
      return decodedText
    } finally {
      // Remove the temporary container
      try {
        const containerToRemove = document.getElementById(tempId)
        if (containerToRemove && containerToRemove.parentNode) {
          containerToRemove.parentNode.removeChild(containerToRemove)
        }
      } catch (cleanupError) {
        console.warn('Error during container cleanup:', cleanupError)
      }
    }
  }

  // Alternative scanning method using canvas
  const scanFileAlternative = async (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      const img = new Image()
      
      img.onload = () => {
        try {
          canvas.width = img.width
          canvas.height = img.height
          ctx?.drawImage(img, 0, 0)
          
          // Try to get image data and process it
          const imageData = ctx?.getImageData(0, 0, canvas.width, canvas.height)
          if (imageData) {
            // This is a fallback - in practice, we'd need a different QR library
            // For now, we'll reject with a helpful message
            reject(new Error('Alternative scanning method not available. Please try a different image.'))
          } else {
            reject(new Error('Could not process image data'))
          }
        } catch (error) {
          reject(error)
        }
      }
      
      img.onerror = () => {
        reject(new Error('Failed to load image for alternative scanning'))
      }
      
      img.src = URL.createObjectURL(file)
    })
  }

  // Centralized error handling
  const handleScanError = (scanError: unknown) => {
    console.error('QR scan error:', scanError)
    
    if (scanError instanceof Error) {
      if (scanError.name === 'NoQRCodeFoundError') {
        setScanError('No QR code found in the image. Please ensure:\n\n' +
                    '• The image contains a clear, readable QR code\n' +
                    '• The QR code is not too small or blurry\n' +
                    '• The image has good contrast and lighting\n' +
                    '• The QR code is not partially cut off or distorted\n' +
                    '• The image is not too dark or overexposed\n' +
                    '• The QR code has sufficient white space around it')
      } else if (scanError.name === 'FileNotFoundError') {
        setScanError('Could not read the image file. Please try a different image.')
      } else if (scanError.message?.includes('Invalid file') || scanError.message?.includes('unsupported')) {
        setScanError('The image file format is not supported or the file is corrupted. Please try a different image.')
      } else if (scanError.message?.includes('Failed to load')) {
        setScanError('Failed to load the image. Please try a different image file.')
      } else if (scanError.message?.includes('timeout') || scanError.message?.includes('Timeout')) {
        setScanError('QR code scanning timed out. The image might be too complex or the QR code too difficult to detect.')
      } else if (scanError.message?.includes('not found') || scanError.message?.includes('Element')) {
        setScanError('Scanner initialization error. Please try refreshing the page and scanning again.')
      } else if (scanError.message?.includes('Alternative scanning method not available')) {
        setScanError('QR code scanning failed. Please try:\n\n' +
                    '• Using a different image\n' +
                    '• Ensuring the QR code is clearly visible\n' +
                    '• Using a higher quality image\n' +
                    '• Refreshing the page and trying again')
      } else {
        // Generic error with more helpful message
        setScanError(`Error scanning QR code: ${scanError.message || 'Unknown error'}\n\n` +
                    'Please try:\n' +
                    '• Using a different image\n' +
                    '• Ensuring the QR code is clearly visible\n' +
                    '• Checking that the image is not corrupted\n' +
                    '• Using a higher quality image')
      }
    } else {
      setScanError('An unexpected error occurred while scanning the QR code. Please try again.')
    }
  }

  const processScannedData = async (data: string) => {
    try {
      let parsedData: ScannedData
      try {
        parsedData = JSON.parse(data)
      } catch {
        // If not JSON, treat as plain text
        setScannedData({ plainText: data })
        setDecryptedData(data)
        
        // Analyze for threats if it's a URL
        if (data.startsWith('http://') || data.startsWith('https://')) {
          setIsAnalyzing(true)
          const analysis = await analyzeURL(data)
          setThreatAnalysis(analysis)
          if (analysis.isSuspicious) {
            setShowThreatAlert(true)
          }
          setIsAnalyzing(false)
        }
        return
      }

      setScannedData(parsedData)

      // Decrypt the data
      if (parsedData.encryptedData && parsedData.algorithm) {
        const decrypted = decryptData(
          parsedData.encryptedData,
          parsedData.algorithm,
          parsedData.iv
        )
        setDecryptedData(decrypted)

        // Analyze for threats if it's a URL
        if (decrypted.startsWith('http://') || decrypted.startsWith('https://')) {
          setIsAnalyzing(true)
          const analysis = await analyzeURL(decrypted)
          setThreatAnalysis(analysis)
          if (analysis.isSuspicious) {
            setShowThreatAlert(true)
          }
          setIsAnalyzing(false)
        }

        // Save scan to database
        if (user) {
          await supabase.from('qr_scans').insert([
            {
              user_id: user.id,
              qr_data: JSON.stringify(parsedData),
              decrypted_data: decrypted,
              is_suspicious: threatAnalysis?.isSuspicious || false,
              threat_level: threatAnalysis?.threatLevel || 'low'
            }
          ])

          // Log threat if detected
          if (threatAnalysis?.isSuspicious) {
            await supabase.from('threat_logs').insert([
              {
                user_id: user.id,
                threat_type: 'suspicious_scan',
                threat_level: threatAnalysis.threatLevel,
                description: `Scanned QR code with suspicious content: ${threatAnalysis.description}`,
                status: 'detected'
              }
            ])
          }

          onScanComplete()
        }
      } else {
        setDecryptedData('No encrypted data found')
      }
    } catch (error) {
      console.error('Error processing scanned data:', error)
      setDecryptedData('Error processing QR code data')
    }
  }

  const getThreatLevelColor = (level: string) => {
    switch (level) {
      case 'low': return 'text-green-600'
      case 'medium': return 'text-yellow-600'
      case 'high': return 'text-orange-600'
      case 'critical': return 'text-red-600'
      default: return 'text-gray-600'
    }
  }

  const getThreatLevelBgColor = (level: string) => {
    switch (level) {
      case 'low': return 'bg-green-100'
      case 'medium': return 'bg-yellow-100'
      case 'high': return 'bg-orange-100'
      case 'critical': return 'bg-red-100'
      default: return 'bg-gray-100'
    }
  }

  const getSecurityScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600'
    if (score >= 60) return 'text-yellow-600'
    if (score >= 40) return 'text-orange-600'
    return 'text-red-600'
  }

  const getSecurityScoreBgColor = (score: number) => {
    if (score >= 80) return 'bg-green-100'
    if (score >= 60) return 'bg-yellow-100'
    if (score >= 40) return 'bg-orange-100'
    return 'bg-red-100'
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="text-center mb-12">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-green-600 to-emerald-600 rounded-2xl mb-6 shadow-lg">
          <Camera className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          Secure QR Code Scanner
        </h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto">
          Advanced QR code scanning with real-time threat detection, security analysis, and malicious link prevention
        </p>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden">
        {/* Scan Method Selection */}
        <div className="bg-gradient-to-r from-gray-50 to-green-50 p-8 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900 mb-6 text-center">Choose Scan Method</h2>
          <div className="flex gap-4 justify-center">
            <button
              onClick={() => {
                setScanMethod('camera')
                setScanError('')
                setFileProcessing(false)
                setSelectedFile(null)
                setFileSecurityCheck(null)
              }}
              className={`flex-1 max-w-xs px-6 py-4 rounded-2xl transition-all duration-300 transform hover:scale-105 ${
                scanMethod === 'camera'
                  ? 'bg-gradient-to-r from-green-600 to-emerald-600 text-white shadow-lg'
                  : 'bg-white text-gray-700 border-2 border-gray-200 hover:border-green-300 hover:shadow-md'
              }`}
            >
              <div className="flex flex-col items-center gap-2">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                  scanMethod === 'camera' ? 'bg-white/20' : 'bg-gray-100'
                }`}>
                  <Camera className="w-6 h-6" />
                </div>
                <span className="font-semibold">Camera Scanner</span>
                <span className="text-sm opacity-80">Use your device camera</span>
              </div>
            </button>
            
            <button
              onClick={() => {
                setScanMethod('file')
                setScanError('')
                setFileProcessing(false)
                setSelectedFile(null)
                setFileSecurityCheck(null)
              }}
              className={`flex-1 max-w-xs px-6 py-4 rounded-2xl transition-all duration-300 transform hover:scale-105 ${
                scanMethod === 'file'
                  ? 'bg-gradient-to-r from-green-600 to-emerald-600 text-white shadow-lg'
                  : 'bg-white text-gray-700 border-2 border-gray-200 hover:border-green-300 hover:shadow-md'
              }`}
            >
              <div className="flex flex-col items-center gap-2">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                  scanMethod === 'file' ? 'bg-white/20' : 'bg-gray-100'
                }`}>
                  <Upload className="w-6 h-6" />
                </div>
                <span className="font-semibold">File Upload</span>
                <span className="text-sm opacity-80">Upload image files</span>
              </div>
            </button>
          </div>
        </div>

        {/* Scanner Content */}
        <div className="p-8">
          {scanMethod === 'camera' && (
            <div className="space-y-6">
              <div className="text-center">
                {!scanning ? (
                  <button
                    onClick={startCameraScan}
                    className="w-full max-w-md bg-gradient-to-r from-green-600 to-emerald-600 text-white py-4 px-8 rounded-2xl font-semibold text-lg shadow-lg hover:shadow-xl transform hover:-translate-y-1 transition-all duration-200"
                  >
                    <Camera className="w-5 h-5 inline mr-2" />
                    Start Camera Scanner
                  </button>
                ) : (
                  <button
                    onClick={stopCameraScan}
                    className="w-full max-w-md bg-gradient-to-r from-red-600 to-pink-600 text-white py-4 px-8 rounded-2xl font-semibold text-lg shadow-lg hover:shadow-xl transform hover:-translate-y-1 transition-all duration-200"
                  >
                    Stop Scanner
                  </button>
                )}
              </div>
              
              <div id="qr-reader" className="mx-auto max-w-md"></div>
            </div>
          )}

          {scanMethod === 'file' && (
            <div className="space-y-6">
              <div className="text-center">
                <p className="text-lg text-gray-700 mb-6">
                  Upload an image containing a QR code to scan
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.png,.jpg,.jpeg,.gif,.bmp,.webp"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={fileProcessing}
                  className="w-full max-w-md bg-gradient-to-r from-green-600 to-emerald-600 text-white py-4 px-8 rounded-2xl font-semibold text-lg shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed transform hover:-translate-y-1 transition-all duration-200"
                >
                  {fileProcessing ? 'Processing Image...' : 'Choose Image to Scan'}
                </button>
                <p className="text-sm text-gray-500 mt-4">
                  Supports PNG, JPG, JPEG, GIF, BMP, and WebP formats
                </p>
              </div>
              
              {/* File Security Check Results */}
              {fileSecurityCheck && (
                <div className={`max-w-md mx-auto p-4 rounded-2xl border-2 ${
                  fileSecurityCheck.isSafe 
                    ? 'bg-green-50 border-green-200' 
                    : 'bg-red-50 border-red-200'
                }`}>
                  <div className="flex items-center gap-3 mb-3">
                    {fileSecurityCheck.isSafe ? (
                      <CheckCircle className="w-5 h-5 text-green-600" />
                    ) : (
                      <XCircle className="w-5 h-5 text-red-600" />
                    )}
                    <h4 className="font-semibold text-gray-900">
                      File Security Analysis
                    </h4>
                  </div>
                  
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-700">Security Score:</span>
                      <span className={`px-2 py-1 rounded-full text-sm font-medium ${getSecurityScoreBgColor(fileSecurityCheck.confidence)} ${getSecurityScoreColor(fileSecurityCheck.confidence)}`}>
                        {fileSecurityCheck.confidence}%
                      </span>
                    </div>
                    
                    {fileSecurityCheck.threats.length > 0 && (
                      <div className="text-sm">
                        <span className="font-medium text-red-700">Threats:</span>
                        <ul className="list-disc list-inside text-red-600 mt-1">
                          {fileSecurityCheck.threats.map((threat, index) => (
                            <li key={index}>{threat}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    
                    {fileSecurityCheck.warnings.length > 0 && (
                      <div className="text-sm">
                        <span className="font-medium text-yellow-700">Warnings:</span>
                        <ul className="list-disc list-inside text-yellow-600 mt-1">
                          {fileSecurityCheck.warnings.map((warning, index) => (
                            <li key={index}>{warning}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}
              
              {scanError && (
                <div className="max-w-md mx-auto p-4 bg-red-50 border-2 border-red-200 rounded-2xl">
                  <div className="text-red-600 font-medium whitespace-pre-line">{scanError}</div>
                </div>
              )}
              
              {/* Security Tips */}
              <div className="max-w-md mx-auto p-4 bg-blue-50 border-2 border-blue-200 rounded-2xl">
                <h4 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" />
                  Security Best Practices
                </h4>
                <ul className="text-sm text-blue-800 space-y-1">
                  <li>• Always verify QR code sources before scanning</li>
                  <li>• Be cautious of QR codes in public places</li>
                  <li>• Check URLs before visiting them</li>
                  <li>• Never enter personal info on suspicious sites</li>
                  <li>• Report suspicious QR codes to authorities</li>
                </ul>
              </div>
              
              {/* File Preview */}
              {selectedFile && (
                <div className="max-w-md mx-auto p-4 bg-gray-50 border-2 border-gray-200 rounded-2xl">
                  <h4 className="font-semibold text-gray-900 mb-3">📁 Selected File Preview</h4>
                  <div className="space-y-3">
                    <div className="bg-white rounded-xl p-3 border border-gray-200">
                      <img
                        src={URL.createObjectURL(selectedFile)}
                        alt="File preview"
                        className="w-full h-32 object-contain rounded-lg border border-gray-200"
                      />
                    </div>
                    <div className="text-sm text-gray-700 space-y-1">
                      <div className="flex justify-between">
                        <span>Filename:</span>
                        <span className="font-medium">{selectedFile.name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Type:</span>
                        <span className="font-medium">{selectedFile.type}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Size:</span>
                        <span className="font-medium">{(selectedFile.size / 1024).toFixed(1)} KB</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Scan Results */}
      {scannedData && (
        <div className="mt-12 bg-white rounded-3xl shadow-2xl border border-gray-100 p-8">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Scan Results</h2>
            <p className="text-gray-600">Decrypted and analyzed content with security assessment</p>
          </div>

          <div className="space-y-6">
            {/* Raw Data */}
            <div className="bg-gray-50 rounded-2xl p-6 border border-gray-200">
              <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <div className="w-8 h-8 bg-gray-200 rounded-lg flex items-center justify-center">
                  <span className="text-sm">📊</span>
                </div>
                Scanned Data
              </h3>
              <pre className="text-sm text-gray-700 overflow-x-auto bg-white p-4 rounded-xl border">
                {JSON.stringify(scannedData, null, 2)}
              </pre>
            </div>

            {/* Decrypted Content */}
            {decryptedData && (
              <div className="bg-blue-50 rounded-2xl p-6 border border-blue-200">
                <h3 className="font-semibold text-blue-900 mb-4 flex items-center gap-2">
                  <div className="w-8 h-8 bg-blue-200 rounded-lg flex items-center justify-center">
                    <span className="text-sm">🔓</span>
                  </div>
                  Decrypted Content
                </h3>
                <div className="text-blue-800 break-words">
                  {decryptedData.startsWith('data:image/') ? (
                    <div className="space-y-4">
                      <p className="text-sm text-blue-700 font-medium">Decoded Image:</p>
                      <div className="bg-white rounded-xl p-4 border border-blue-200">
                        <img
                          src={decryptedData}
                          alt="Decoded from QR code"
                          className="max-w-full h-48 object-contain rounded-lg border border-gray-200"
                        />
                      </div>
                      
                      {scannedData?.metadata && (
                        <div className="bg-white rounded-xl p-4 border border-blue-200">
                          <h4 className="font-medium text-blue-900 mb-3">Image Metadata</h4>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                            {scannedData.metadata.filename && (
                              <div className="flex justify-between">
                                <span className="text-blue-700">Filename:</span>
                                <span className="font-medium">{scannedData.metadata.filename}</span>
                              </div>
                            )}
                            {scannedData.metadata.mimeType && (
                              <div className="flex justify-between">
                                <span className="text-blue-700">Type:</span>
                                <span className="font-medium">{scannedData.metadata.mimeType}</span>
                              </div>
                            )}
                            {scannedData.metadata.size && (
                              <div className="flex justify-between">
                                <span className="text-blue-700">Size:</span>
                                <span className="font-medium">{(scannedData.metadata.size / 1024).toFixed(1)} KB</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      
                      <button
                        onClick={() => {
                          const link = document.createElement('a')
                          link.download = `decoded-image-${Date.now()}.png`
                          link.href = decryptedData
                          link.click()
                        }}
                        className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-3 px-6 rounded-xl font-semibold shadow-lg hover:shadow-xl transform hover:-translate-y-1 transition-all duration-200 flex items-center justify-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        Download Image
                      </button>
                    </div>
                  ) : decryptedData.startsWith('http://') || decryptedData.startsWith('https://') ? (
                    <div className="bg-white rounded-xl p-4 border border-blue-200">
                      <p className="text-sm text-blue-700 mb-2">Detected URL:</p>
                      <a
                        href={decryptedData}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:text-blue-800 font-medium break-all hover:underline"
                      >
                        {decryptedData}
                      </a>
                    </div>
                  ) : (
                    <div className="bg-white rounded-xl p-4 border border-blue-200">
                      <p className="text-sm text-blue-700 mb-2">Text Content:</p>
                      <p className="font-medium break-words">{decryptedData}</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Threat Analysis */}
      {threatAnalysis && (
        <div className="mt-8 bg-white rounded-3xl shadow-2xl border border-gray-100 p-8">
          <div className="flex items-center gap-3 mb-6">
            {threatAnalysis.isSuspicious ? (
              <div className="w-12 h-12 bg-orange-100 rounded-2xl flex items-center justify-center">
                <AlertTriangle className="w-6 h-6 text-orange-600" />
              </div>
            ) : (
              <div className="w-12 h-12 bg-green-100 rounded-2xl flex items-center justify-center">
                <CheckCircle className="w-6 h-6 text-green-600" />
              </div>
            )}
            <div>
              <h3 className="text-xl font-bold text-gray-900">Security Analysis</h3>
              <div className="flex items-center gap-3 mt-2">
                <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${getThreatLevelBgColor(threatAnalysis.threatLevel)} ${getThreatLevelColor(threatAnalysis.threatLevel)}`}>
                  {threatAnalysis.threatLevel.toUpperCase()} THREAT LEVEL
                </span>
                {threatAnalysis.securityScore !== undefined && (
                  <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${getSecurityScoreBgColor(threatAnalysis.securityScore)} ${getSecurityScoreColor(threatAnalysis.securityScore)}`}>
                    Security Score: {threatAnalysis.securityScore}%
                  </span>
                )}
              </div>
            </div>
          </div>
          
          <p className="text-gray-700 mb-4">{threatAnalysis.description}</p>
          
          {/* Redirect Chain */}
          {threatAnalysis.redirectChain && threatAnalysis.redirectChain.length > 1 && (
            <div className="bg-yellow-50 rounded-2xl p-4 border border-yellow-200 mb-4">
              <h4 className="font-semibold text-yellow-900 mb-2 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                Redirect Chain Detected
              </h4>
              <div className="space-y-2">
                {threatAnalysis.redirectChain.map((url, index) => (
                  <div key={index} className="flex items-center gap-2 text-sm">
                    <span className="text-yellow-700 font-medium">{index + 1}.</span>
                    <span className="text-yellow-800 break-all">{url}</span>
                    {index < threatAnalysis.redirectChain!.length - 1 && (
                      <span className="text-yellow-600">→</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          
          {/* Categories */}
          {threatAnalysis.categories && (
            <div className="flex flex-wrap gap-2 mb-4">
              {threatAnalysis.categories.map((category: string, index: number) => (
                <span
                  key={index}
                  className="px-3 py-1 bg-gray-100 text-gray-700 text-sm rounded-full font-medium"
                >
                  {category}
                </span>
              ))}
            </div>
          )}
          
          {/* Recommendations */}
          {threatAnalysis.recommendations && threatAnalysis.recommendations.length > 0 && (
            <div className="bg-blue-50 rounded-2xl p-4 border border-blue-200">
              <h4 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
                <Info className="w-4 h-4" />
                Security Recommendations
              </h4>
              <ul className="list-disc list-inside text-blue-800 space-y-1">
                {threatAnalysis.recommendations.map((rec, index) => (
                  <li key={index}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Threat Alert */}
      {showThreatAlert && threatAnalysis?.isSuspicious && (
        <div className="mt-8 bg-gradient-to-r from-red-50 to-orange-50 border-2 border-red-200 rounded-3xl p-8">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center">
              <Shield className="w-6 h-6 text-red-600" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-red-800">🚨 Security Alert</h3>
              <p className="text-red-700">This scanned content has been flagged as potentially dangerous</p>
            </div>
          </div>
          
          <div className="bg-white rounded-2xl p-6 border border-red-200 mb-6">
            <h4 className="font-semibold text-red-800 mb-3">Threat Details:</h4>
            <div className="space-y-2 text-red-700">
              <p><strong>Level:</strong> {threatAnalysis.threatLevel.toUpperCase()}</p>
              <p><strong>Description:</strong> {threatAnalysis.description}</p>
              {threatAnalysis.securityScore !== undefined && (
                <p><strong>Security Score:</strong> {threatAnalysis.securityScore}%</p>
              )}
            </div>
          </div>
          
          <div className="flex gap-4">
            <button
              onClick={() => setShowThreatAlert(false)}
              className="bg-red-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-red-700 transition-colors"
            >
              Acknowledge Alert
            </button>
            <button
              onClick={() => {
                // Report to authorities or security team
                alert('Reporting feature would be implemented here')
              }}
              className="bg-orange-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-orange-700 transition-colors"
            >
              Report Threat
            </button>
          </div>
        </div>
      )}

      {/* Analysis Status */}
      {isAnalyzing && (
        <div className="mt-8 bg-blue-50 border-2 border-blue-200 rounded-3xl p-8 text-center">
          <div className="animate-spin w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full mx-auto mb-4"></div>
          <h3 className="text-lg font-semibold text-blue-900 mb-2">Analyzing Security Threats</h3>
          <p className="text-blue-700">Performing comprehensive security analysis...</p>
        </div>
      )}
    </div>
  )
}
