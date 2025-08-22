'use client'

import { useState, useRef } from 'react'
import QRCode from 'qrcode'
import { encryptData } from '@/lib/encryption'
import { analyzeURL } from '@/lib/threatDetection'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { Shield, Download, AlertTriangle, CheckCircle, Image as ImageIcon, X } from 'lucide-react'

interface QRCodeGeneratorProps {
  onQRGenerated: () => void
}

interface EncodedData {
  type: 'text' | 'image'
  content: string
  metadata?: {
    filename?: string
    mimeType?: string
    size?: number
  }
}

export default function QRCodeGenerator({ onQRGenerated }: QRCodeGeneratorProps) {
  const { user } = useAuth()
  const [data, setData] = useState('')
  const [encodedData, setEncodedData] = useState<EncodedData | null>(null)
  const [encryptionAlgorithm, setEncryptionAlgorithm] = useState<'AES' | 'DES'>('AES')
  const [errorCorrectionLevel, setErrorCorrectionLevel] = useState<'L' | 'M' | 'Q' | 'H'>('H')
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('')
  const [isGenerating, setIsGenerating] = useState(false)
  const [isCompressing, setIsCompressing] = useState(false)
  const [compressionStatus, setCompressionStatus] = useState<string>('')
  const [threatAnalysis, setThreatAnalysis] = useState<any>(null)
  const [showThreatAlert, setShowThreatAlert] = useState(false)
  const [isImageMode, setIsImageMode] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    // Check file size (limit to 500KB for better QR code compatibility)
    if (file.size > 500 * 1024) {
      alert('Image size must be less than 500KB for optimal QR code encoding. Larger images will be heavily compressed and may lose quality.')
      return
    }

    // Check file type
    if (!file.type.startsWith('image/')) {
      alert('Please select a valid image file')
      return
    }

    const reader = new FileReader()
    reader.onload = (e) => {
      const base64 = e.target?.result as string
      setEncodedData({
        type: 'image',
        content: base64,
        metadata: {
          filename: file.name,
          mimeType: file.type,
          size: file.size
        }
      })
      setIsImageMode(true)
    }
    reader.readAsDataURL(file)
  }

  const compressImage = (base64: string, maxWidth: number = 200, maxHeight: number = 200, quality: number = 0.7): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        
        if (!ctx) {
          resolve(base64)
          return
        }

        // Calculate new dimensions maintaining aspect ratio
        let { width, height } = img
        if (width > height) {
          if (width > maxWidth) {
            height = (height * maxWidth) / width
            width = maxWidth
          }
        } else {
          if (height > maxHeight) {
            width = (width * maxHeight) / height
            height = maxHeight
          }
        }

        canvas.width = width
        canvas.height = height

        // Draw and compress
        ctx.drawImage(img, 0, 0, width, height)
        const compressedBase64 = canvas.toDataURL('image/jpeg', quality)
        resolve(compressedBase64)
      }
      img.src = base64
    })
  }

  const compressImageAggressively = async (base64: string): Promise<string> => {
    // Try multiple compression strategies with more aggressive settings
    const strategies = [
      { width: 120, height: 120, quality: 0.5, format: 'image/jpeg' },
      { width: 100, height: 100, quality: 0.4, format: 'image/jpeg' },
      { width: 80, height: 80, quality: 0.3, format: 'image/jpeg' },
      { width: 60, height: 60, quality: 0.2, format: 'image/jpeg' },
      { width: 50, height: 50, quality: 0.15, format: 'image/jpeg' },
      { width: 40, height: 40, quality: 0.1, format: 'image/jpeg' }
    ]

    for (let i = 0; i < strategies.length; i++) {
      const strategy = strategies[i]
      try {
        setCompressionStatus(`Compressing to ${strategy.width}x${strategy.height} (${Math.round(strategy.quality * 100)}% quality)...`)
        const compressed = await compressImage(base64, strategy.width, strategy.height, strategy.quality)
        
        // Check if size is acceptable for QR codes (target 1.5KB for reliable encoding)
        if (compressed.length <= 1500) {
          setCompressionStatus(`Compression successful! Size: ${(compressed.length / 1024).toFixed(1)}KB`)
          return compressed
        }
      } catch (error) {
        console.log(`Compression strategy failed: ${strategy.width}x${strategy.height} at ${strategy.quality} quality`)
        continue
      }
    }

    // If all strategies fail, try the most aggressive compression
    setCompressionStatus('Applying maximum compression...')
    return await compressImage(base64, 30, 30, 0.05)
  }

  const removeImage = () => {
    setEncodedData(null)
    setIsImageMode(false)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const generateQRCode = async () => {
    if (!data.trim() && !encodedData) return

    setIsGenerating(true)
    try {
      let contentToEncode: string
      let originalData: string

      if (isImageMode && encodedData) {
        // Compress the image to fit in QR code
        try {
          setIsCompressing(true)
          
          // Use aggressive compression strategy
          const compressedImage = await compressImageAggressively(encodedData.content)
          
          // Final size check - if still too large, provide helpful guidance
          if (compressedImage.length > 2000) {
            const originalSize = (encodedData.content.length / 1024).toFixed(1)
            const compressedSize = (compressedImage.length / 1024).toFixed(1)
            
            alert(`Image compression failed! Even after maximum compression, the image is still too large for reliable QR code generation.\n\n` +
                  `Original size: ${originalSize}KB\n` +
                  `Compressed size: ${compressedSize}KB\n\n` +
                  `Please try:\n` +
                  `1. A much smaller image (under 100KB original size)\n` +
                  `2. A simple image with few details and solid colors\n` +
                  `3. Convert to black and white first\n` +
                  `4. Switch to text mode instead`)
            
            setIsGenerating(false)
            setIsCompressing(false)
            return
          }
          
          contentToEncode = compressedImage
          originalData = `[IMAGE] ${encodedData.metadata?.filename || 'image'}`
          
          // Show compression info to user
          const originalSize = (encodedData.content.length / 1024).toFixed(1)
          const compressedSize = (compressedImage.length / 1024).toFixed(1)
          console.log(`Image compressed from ${originalSize}KB to ${compressedSize}KB`)
          
        } catch (error) {
          console.error('Error compressing image:', error)
          alert('Error processing image. Please try a different image or switch to text mode.')
          setIsGenerating(false)
          setIsCompressing(false)
          return
        } finally {
          setIsCompressing(false)
          setCompressionStatus('')
        }
      } else {
        // For text, use the existing logic
        contentToEncode = data
        originalData = data
      }

      // Check data size before encryption (QR codes have practical limits)
      const maxDataSize = 2953 // Maximum data capacity for QR code version 40 with H error correction
      if (contentToEncode.length > maxDataSize) {
        alert(`Data is too large for QR code generation!\n\n` +
              `Current size: ${contentToEncode.length} characters\n` +
              `Maximum size: ${maxDataSize} characters\n\n` +
              `Please reduce the data size or split it into multiple QR codes.`)
        setIsGenerating(false)
        return
      }

      // Encrypt the data
      const encrypted = encryptData(contentToEncode, encryptionAlgorithm)
      
      // Create the data to encode (including encryption metadata)
      const qrData = {
        encryptedData: encrypted.encryptedData,
        algorithm: encrypted.algorithm,
        iv: encrypted.iv,
        timestamp: new Date().toISOString(),
        dataType: isImageMode ? 'image' : 'text',
        metadata: encodedData?.metadata
      }

      // Check final QR data size
      const finalDataSize = JSON.stringify(qrData).length
      if (finalDataSize > maxDataSize) {
        alert(`Encrypted data is too large for QR code generation!\n\n` +
              `Final size: ${finalDataSize} characters\n` +
              `Maximum size: ${maxDataSize} characters\n\n` +
              `Please try:\n` +
              `1. Reduce the original data size\n` +
              `2. Use a different encryption algorithm\n` +
              `3. Split data into multiple QR codes`)
        setIsGenerating(false)
        return
      }

      // Generate QR code with error correction
      const qrOptions = {
        errorCorrectionLevel,
        type: 'image/png' as const,
        quality: 0.92,
        margin: 1,
        color: {
          dark: '#000000',
          light: '#FFFFFF'
        }
      }

      try {
        const dataUrl = await QRCode.toDataURL(JSON.stringify(qrData), qrOptions)
        setQrCodeDataUrl(dataUrl)

        // Analyze for threats if it's a URL
        if (data.startsWith('http://') || data.startsWith('https://')) {
          const analysis = await analyzeURL(data)
          setThreatAnalysis(analysis)
          if (analysis.isSuspicious) {
            setShowThreatAlert(true)
          }
        }

        // Save to database
        if (user) {
          await supabase.from('qr_codes').insert([
            {
              user_id: user.id,
              original_data: originalData,
              encrypted_data: JSON.stringify(qrData),
              encryption_algorithm: encryptionAlgorithm,
              error_correction_level: errorCorrectionLevel,
              is_suspicious: threatAnalysis?.isSuspicious || false,
              threat_level: threatAnalysis?.threatLevel || 'low'
            }
          ])

          // Log threat if detected
          if (threatAnalysis?.isSuspicious) {
            await supabase.from('threat_logs').insert([
              {
                user_id: user.id,
                threat_type: 'suspicious_generation',
                threat_level: threatAnalysis.threatLevel,
                description: `Generated QR code with suspicious content: ${threatAnalysis.description}`,
                status: 'detected'
              }
            ])
          }
        }
      } catch (qrError: any) {
        console.error('QR code generation error:', qrError)
        
        if (qrError.message?.includes('too big') || qrError.message?.includes('too large')) {
          alert(`QR code generation failed: Data is too large!\n\n` +
                `Please reduce the data size or split it into multiple QR codes.`)
        } else {
          alert(`QR code generation failed: ${qrError.message || 'Unknown error'}\n\n` +
                `Please try reducing the data size or using different settings.`)
        }
        setIsGenerating(false)
        return
      }

    } catch (error) {
      console.error('Error generating QR code:', error)
      alert('Error generating QR code. Please try again.')
    } finally {
      setIsGenerating(false)
    }
  }

  const downloadQRCode = () => {
    if (!qrCodeDataUrl) return
    
    const link = document.createElement('a')
    link.download = `qr-code-${Date.now()}.png`
    link.href = qrCodeDataUrl
    link.click()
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

  const testQRCodeGeneration = async () => {
    // Create a simple test image for debugging
    const canvas = document.createElement('canvas')
    canvas.width = 50
    canvas.height = 50
    const ctx = canvas.getContext('2d')
    
    if (ctx) {
      // Draw a simple test pattern
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, 50, 50)
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(10, 10, 30, 30)
      
      const testImageData = canvas.toDataURL('image/png')
      
      setEncodedData({
        type: 'image',
        content: testImageData,
        metadata: {
          filename: 'test-image.png',
          mimeType: 'image/png',
          size: testImageData.length
        }
      })
      setIsImageMode(true)
      
      console.log('Test image created, size:', (testImageData.length / 1024).toFixed(1), 'KB')
    }
  }

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <div className="text-center mb-12">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl mb-6 shadow-lg">
          <Shield className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          Generate Secure QR Code
        </h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto">
          Create encrypted QR codes with military-grade security and advanced features
        </p>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden">
        {/* Data Type Selection */}
        <div className="bg-gradient-to-r from-gray-50 to-blue-50 p-8 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900 mb-6 text-center">Choose Data Type</h2>
          <div className="flex gap-4 justify-center">
            <button
              onClick={() => {
                setIsImageMode(false)
                setEncodedData(null)
              }}
              className={`flex-1 max-w-xs px-6 py-4 rounded-2xl transition-all duration-300 transform hover:scale-105 ${
                !isImageMode
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg'
                  : 'bg-white text-gray-700 border-2 border-gray-200 hover:border-blue-300 hover:shadow-md'
              }`}
            >
              <div className="flex flex-col items-center gap-2">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                  !isImageMode ? 'bg-white/20' : 'bg-gray-100'
                }`}>
                  <span className="text-2xl">📝</span>
                </div>
                <span className="font-semibold">Text & URLs</span>
                <span className="text-sm opacity-80">Encode text, links, or data</span>
              </div>
            </button>
            
            <button
              onClick={() => setIsImageMode(true)}
              className={`flex-1 max-w-xs px-6 py-4 rounded-2xl transition-all duration-300 transform hover:scale-105 ${
                isImageMode
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg'
                  : 'bg-white text-gray-700 border-2 border-gray-200 hover:border-blue-300 hover:shadow-md'
              }`}
            >
              <div className="flex flex-col items-center gap-2">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                  isImageMode ? 'bg-white/20' : 'bg-gray-100'
                }`}>
                  <ImageIcon className="w-6 h-6" />
                </div>
                <span className="font-semibold">Images</span>
                <span className="text-sm opacity-80">Encode photos & graphics</span>
              </div>
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="p-8">
          {/* Text Input */}
          {!isImageMode && (
            <div className="mb-8">
              <label className="block text-lg font-semibold text-gray-900 mb-4">
                Data to Encode
              </label>
              <textarea
                value={data}
                onChange={(e) => setData(e.target.value)}
                placeholder="Enter text, URL, or any data to encode..."
                className="w-full px-6 py-4 border-2 border-gray-200 rounded-2xl focus:outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all duration-200 resize-none text-gray-900 bg-white"
                rows={4}
              />
            </div>
          )}

          {/* Image Input */}
          {isImageMode && (
            <div className="mb-8">
              <label className="block text-lg font-semibold text-gray-900 mb-4">
                Image to Encode
              </label>
              {!encodedData ? (
                <div className="border-2 border-dashed border-gray-300 rounded-2xl p-12 text-center hover:border-blue-400 transition-colors duration-200">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-col items-center gap-4 text-gray-600 hover:text-blue-600 transition-colors"
                  >
                    <div className="w-20 h-20 bg-gradient-to-r from-blue-100 to-indigo-100 rounded-2xl flex items-center justify-center">
                      <ImageIcon className="w-10 h-10 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-xl font-semibold mb-2">Click to upload image</p>
                      <p className="text-gray-500 mb-4">Supports JPG, PNG, GIF (Max 500KB)</p>
                      <div className="p-4 bg-blue-50 rounded-xl text-sm text-blue-700 max-w-md mx-auto">
                        <p className="font-medium mb-2">💡 Tips for better compression:</p>
                        <ul className="space-y-1 text-left">
                          <li>• Use simple images with few details</li>
                          <li>• Avoid complex patterns or text</li>
                          <li>• Smaller original files work better</li>
                          <li>• Solid colors compress better than gradients</li>
                          <li>• Black & white images work best</li>
                        </ul>
                      </div>
                      <div className="mt-4 p-3 bg-yellow-50 rounded-xl text-sm text-yellow-700 max-w-md mx-auto">
                        <p className="font-medium mb-1">⚠️ Important:</p>
                        <p>Images will be automatically compressed to fit in QR codes. Very large or complex images may not work well.</p>
                      </div>
                    </div>
                  </button>
                </div>
              ) : (
                <div className="border-2 border-gray-200 rounded-2xl p-6 bg-gradient-to-r from-gray-50 to-blue-50">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                        <ImageIcon className="w-5 h-5 text-blue-600" />
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900">{encodedData.metadata?.filename}</p>
                        <p className="text-sm text-gray-500">
                          ({((encodedData.metadata?.size || 0) / 1024).toFixed(1)} KB)
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={removeImage}
                      className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center text-red-600 hover:bg-red-200 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                  <img
                    src={encodedData.content}
                    alt="Preview"
                    className="w-full h-40 object-contain rounded-xl border border-gray-200 bg-white"
                  />
                  <div className="mt-4 p-3 bg-blue-50 rounded-xl text-sm text-blue-700">
                    <p className="font-medium mb-1">📊 Compression Info:</p>
                    <p>This image will be automatically compressed to fit in a QR code. The final size will be much smaller than the original.</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Settings Grid */}
          <div className="grid md:grid-cols-2 gap-6 mb-8">
            <div className="bg-gray-50 rounded-2xl p-6">
              <label className="block text-sm font-semibold text-gray-700 mb-3">
                Encryption Algorithm
              </label>
              <select
                value={encryptionAlgorithm}
                onChange={(e) => setEncryptionAlgorithm(e.target.value as 'AES' | 'DES')}
                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all duration-200 bg-white text-gray-900"
              >
                <option value="AES">AES (Recommended)</option>
                <option value="DES">DES</option>
              </select>
            </div>

            <div className="bg-gray-50 rounded-2xl p-6">
              <label className="block text-sm font-semibold text-gray-700 mb-3">
                Error Correction Level
              </label>
              <select
                value={errorCorrectionLevel}
                onChange={(e) => setErrorCorrectionLevel(e.target.value as 'L' | 'M' | 'Q' | 'H')}
                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all duration-200 bg-white text-gray-900"
              >
                <option value="L">L (7%)</option>
                <option value="M">M (15%)</option>
                <option value="Q">Q (25%)</option>
                <option value="H">H (30%)</option>
              </select>
            </div>
          </div>

          {/* Generate Button */}
          <button
            onClick={generateQRCode}
            disabled={isGenerating || isCompressing || (!data.trim() && !encodedData)}
            className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white py-4 px-8 rounded-2xl font-semibold text-lg shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed transform hover:-translate-y-1 transition-all duration-200"
          >
            {isCompressing ? 'Compressing Image...' : isGenerating ? 'Generating...' : 'Generate Secure QR Code'}
          </button>
          
          {/* Test Button for Debugging */}
          {isImageMode && (
            <div className="mt-4 text-center">
              <button
                onClick={testQRCodeGeneration}
                className="text-sm text-blue-600 hover:text-blue-800 underline"
              >
                🧪 Test with simple image (for debugging)
              </button>
            </div>
          )}
          
          {/* Compression Status */}
          {isCompressing && compressionStatus && (
            <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded-2xl">
              <div className="flex items-center gap-3">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                <span className="text-blue-700 font-medium">{compressionStatus}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Generated QR Code */}
      {qrCodeDataUrl && (
        <div className="mt-12 bg-white rounded-3xl shadow-2xl border border-gray-100 p-8">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Your Secure QR Code</h2>
            <p className="text-gray-600">Ready to use and share securely</p>
          </div>
          
          <div className="flex flex-col lg:flex-row items-center gap-8">
            <div className="flex-1">
              <div className="bg-gradient-to-r from-gray-50 to-blue-50 rounded-3xl p-8 border-2 border-gray-200">
                <img
                  src={qrCodeDataUrl}
                  alt="Generated QR Code"
                  className="mx-auto w-64 h-64 border-4 border-white rounded-2xl shadow-lg"
                />
              </div>
            </div>
            
            <div className="flex-1 space-y-6">
              <div className="bg-blue-50 rounded-2xl p-6 border border-blue-200">
                <h3 className="font-semibold text-blue-900 mb-3">QR Code Details</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-blue-700">Encryption:</span>
                    <span className="font-medium">{encryptionAlgorithm}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-blue-700">Error Correction:</span>
                    <span className="font-medium">{errorCorrectionLevel}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-blue-700">Data Type:</span>
                    <span className="font-medium">{isImageMode ? 'Image' : 'Text'}</span>
                  </div>
                </div>
              </div>
              
              <button
                onClick={downloadQRCode}
                className="w-full bg-gradient-to-r from-green-500 to-emerald-600 text-white py-4 px-6 rounded-2xl font-semibold shadow-lg hover:shadow-xl transform hover:-translate-y-1 transition-all duration-200 flex items-center justify-center gap-3"
              >
                <Download className="w-5 h-5" />
                Download QR Code
              </button>
            </div>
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
        <div className="mt-8 bg-gradient-to-r from-orange-50 to-red-50 border-2 border-orange-200 rounded-3xl p-8">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 bg-orange-100 rounded-2xl flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-orange-600" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-orange-800">Security Warning</h3>
              <p className="text-orange-700">This content has been flagged as potentially suspicious</p>
            </div>
          </div>
          
          <p className="text-orange-700 mb-6">
            This URL has been flagged as potentially suspicious. Please review before sharing.
          </p>
          
          <button
            onClick={() => setShowThreatAlert(false)}
            className="bg-orange-600 text-white px-6 py-3 rounded-xl font-semibold hover:bg-orange-700 transition-colors"
          >
            Acknowledge Warning
          </button>
        </div>
      )}
    </div>
  )
}
