'use client'

import { useState, useRef, useEffect } from 'react'
import { Html5QrcodeScanner } from 'html5-qrcode'
import { decryptData } from '@/lib/encryption'
import { analyzeURL } from '@/lib/threatDetection'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Camera, Upload, AlertTriangle, CheckCircle, Shield, Download } from 'lucide-react'

interface QRCodeScannerProps {
  onScanComplete: () => void
}

export default function QRCodeScanner({ onScanComplete }: QRCodeScannerProps) {
  const { user } = useAuth()
  const [scanning, setScanning] = useState(false)
  const [scannedData, setScannedData] = useState<any>(null)
  const [decryptedData, setDecryptedData] = useState<string>('')
  const [threatAnalysis, setThreatAnalysis] = useState<any>(null)
  const [showThreatAlert, setShowThreatAlert] = useState(false)
  const [scanMethod, setScanMethod] = useState<'camera' | 'file'>('camera')
  const [scanError, setScanError] = useState<string>('')
  const [fileProcessing, setFileProcessing] = useState(false)
  const scannerRef = useRef<Html5QrcodeScanner | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear()
      }
    }
  }, [])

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

  const onScanError = (error: any) => {
    // Handle scan errors silently
    console.log('Scan error:', error)
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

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

    try {
      setFileProcessing(true)
      setScanError('') // Clear any previous errors
      
      // For image files, we need to use the HTML5 QR scanner to decode the image
      // Create a temporary URL for the image
      const imageUrl = URL.createObjectURL(file)
      
      // Create a temporary div for file scanning (since qr-reader might not exist)
      const tempDiv = document.createElement('div')
      tempDiv.id = 'temp-qr-reader'
      tempDiv.style.display = 'none'
      document.body.appendChild(tempDiv)
      
      // Use the HTML5 QR scanner to decode the image
      const html5QrCode = new (await import('html5-qrcode')).Html5Qrcode("temp-qr-reader")
      
      try {
        const decodedText = await html5QrCode.scanFile(file, true)
        await processScannedData(decodedText)
      } catch (scanError: any) {
        if (scanError.name === 'NoQRCodeFoundError') {
          setScanError('No QR code found in the image. Please make sure:\n\n' +
                      '• The image contains a clear, readable QR code\n' +
                      '• The QR code is not too small or blurry\n' +
                      '• The image has good contrast\n' +
                      '• The QR code is not partially cut off')
        } else if (scanError.name === 'FileNotFoundError') {
          setScanError('Could not read the image file. Please try a different image.')
        } else if (scanError.message?.includes('Invalid file')) {
          setScanError('The image file is corrupted or in an unsupported format. Please try a different image.')
        } else {
          setScanError('Error scanning QR code from image. Please try a different image or ensure the QR code is clearly visible.')
        }
      } finally {
        // Clean up
        URL.revokeObjectURL(imageUrl)
        html5QrCode.clear()
        // Remove the temporary div
        if (document.getElementById('temp-qr-reader')) {
          document.body.removeChild(tempDiv)
        }
      }
    } catch (error) {
      console.error('Error processing image file:', error)
      setScanError('Error processing image file. Please try again or use a different image.')
    } finally {
      setFileProcessing(false)
    }
  }

  const processScannedData = async (data: string) => {
    try {
      let parsedData
      try {
        parsedData = JSON.parse(data)
      } catch {
        // If not JSON, treat as plain text
        setScannedData({ plainText: data })
        setDecryptedData(data)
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
          const analysis = await analyzeURL(decrypted)
          setThreatAnalysis(analysis)
          if (analysis.isSuspicious) {
            setShowThreatAlert(true)
          }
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

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="text-center mb-12">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-green-600 to-emerald-600 rounded-2xl mb-6 shadow-lg">
          <Camera className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          Scan QR Code
        </h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto">
          Decrypt and analyze QR codes with advanced security features and threat detection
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
              
              {scanError && (
                <div className="max-w-md mx-auto p-4 bg-red-50 border-2 border-red-200 rounded-2xl">
                  <div className="text-red-600 font-medium whitespace-pre-line">{scanError}</div>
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
            <p className="text-gray-600">Decrypted and analyzed content</p>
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
              <span className={`inline-block px-3 py-1 rounded-full text-sm font-medium ${getThreatLevelColor(threatAnalysis.threatLevel)}`}>
                {threatAnalysis.threatLevel.toUpperCase()} THREAT LEVEL
              </span>
            </div>
          </div>
          
          <p className="text-gray-700 mb-4">{threatAnalysis.description}</p>
          
          {threatAnalysis.categories && (
            <div className="flex flex-wrap gap-2">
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
              <h3 className="text-xl font-bold text-red-800">Security Alert</h3>
              <p className="text-red-700">This scanned content has been flagged as potentially dangerous</p>
            </div>
          </div>
          
          <p className="text-red-700 mb-6">
            This scanned content has been flagged as potentially dangerous. Proceed with extreme caution.
          </p>
          
          <button
            onClick={() => setShowThreatAlert(false)}
            className="bg-red-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-red-700 transition-colors"
          >
            Acknowledge Alert
          </button>
        </div>
      )}
    </div>
  )
}
