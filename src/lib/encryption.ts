import CryptoJS from 'crypto-js'

const SECRET_KEY = process.env.NEXT_PUBLIC_ENCRYPTION_KEY || 'your-secret-key-here'

export interface EncryptionResult {
  encryptedData: string
  algorithm: string
  iv?: string
}

export function encryptData(data: string, algorithm: 'AES' | 'DES' = 'AES'): EncryptionResult {
  try {
    if (algorithm === 'AES') {
      const iv = CryptoJS.lib.WordArray.random(16)
      const encrypted = CryptoJS.AES.encrypt(data, SECRET_KEY, {
        iv: iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
      })
      
      return {
        encryptedData: encrypted.toString(),
        algorithm: 'AES',
        iv: iv.toString()
      }
    } else if (algorithm === 'DES') {
      const encrypted = CryptoJS.DES.encrypt(data, SECRET_KEY)
      
      return {
        encryptedData: encrypted.toString(),
        algorithm: 'DES'
      }
    }
    
    throw new Error('Unsupported algorithm')
  } catch (error) {
    console.error('Encryption error:', error)
    throw new Error('Failed to encrypt data')
  }
}

export function decryptData(encryptedData: string, algorithm: string, iv?: string): string {
  try {
    if (algorithm === 'AES') {
      if (!iv) throw new Error('IV required for AES decryption')
      
      const decrypted = CryptoJS.AES.decrypt(encryptedData, SECRET_KEY, {
        iv: CryptoJS.enc.Hex.parse(iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
      })
      
      return decrypted.toString(CryptoJS.enc.Utf8)
    } else if (algorithm === 'DES') {
      const decrypted = CryptoJS.DES.decrypt(encryptedData, SECRET_KEY)
      return decrypted.toString(CryptoJS.enc.Utf8)
    }
    
    throw new Error('Unsupported algorithm')
  } catch (error) {
    console.error('Decryption error:', error)
    throw new Error('Failed to decrypt data')
  }
}

export function generateRandomKey(length: number = 32): string {
  return CryptoJS.lib.WordArray.random(length).toString()
}
