'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { QRCode, QRScan, ThreatLog } from '@/lib/supabase'
import { 
  QrCode, 
  Camera, 
  Shield, 
  AlertTriangle, 
  BarChart3, 
  Clock, 
  TrendingUp,
  LogOut,
  Settings
} from 'lucide-react'
import Link from 'next/link'

export default function Dashboard() {
  const { user, signOut } = useAuth()
  const [stats, setStats] = useState({
    qrCodesGenerated: 0,
    qrCodesScanned: 0,
    threatsDetected: 0,
    recentThreats: 0
  })
  const [recentQRs, setRecentQRs] = useState<QRCode[]>([])
  const [recentScans, setRecentScans] = useState<QRScan[]>([])
  const [recentThreats, setRecentThreats] = useState<ThreatLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (user) {
      fetchDashboardData()
    }
  }, [user])

  const fetchDashboardData = async () => {
    try {
      setLoading(true)
      
      // Fetch statistics with error handling for each table
      let qrCodes: any[] = []
      let scans: any[] = []
      let threats: any[] = []
      
      try {
        const qrCodesResult = await supabase.from('qr_codes').select('*').eq('user_id', user!.id)
        qrCodes = qrCodesResult.data || []
      } catch (error) {
        console.log('QR codes table not accessible:', error)
      }
      
      try {
        const scansResult = await supabase.from('qr_scans').select('*').eq('user_id', user!.id)
        scans = scansResult.data || []
      } catch (error) {
        console.log('QR scans table not accessible:', error)
      }
      
      try {
        const threatsResult = await supabase.from('threat_logs').select('*').eq('user_id', user!.id)
        threats = threatsResult.data || []
      } catch (error) {
        console.log('Threat logs table not accessible:', error)
      }

      setStats({
        qrCodesGenerated: qrCodes.length,
        qrCodesScanned: scans.length,
        threatsDetected: threats.length,
        recentThreats: threats.filter(t => 
          new Date(t.created_at) > new Date(Date.now() - 24 * 60 * 60 * 1000)
        ).length
      })

      // Fetch recent data
      setRecentQRs(qrCodes.slice(-5).reverse())
      setRecentScans(scans.slice(-5).reverse())
      setRecentThreats(threats.slice(-5).reverse())
    } catch (error) {
      console.error('Error fetching dashboard data:', error)
      setError('Failed to load dashboard data. Please check your connection.')
    } finally {
      setLoading(false)
    }
  }

  const getThreatLevelColor = (level: string) => {
    switch (level) {
      case 'low': return 'text-green-600 bg-green-100'
      case 'medium': return 'text-yellow-600 bg-yellow-100'
      case 'high': return 'text-orange-600 bg-orange-100'
      case 'critical': return 'text-red-600 bg-red-100'
      default: return 'text-gray-600 bg-gray-100'
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="text-center mb-12">
        <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-r from-purple-600 to-pink-600 rounded-2xl mb-6 shadow-lg">
          <BarChart3 className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          Welcome back, {user?.username}!
        </h1>
        <p className="text-lg text-gray-600 max-w-2xl mx-auto">
          Track your QR code usage, scan history, and security insights
        </p>
      </div>

      {/* Error Display */}
      {error && (
        <div className="mb-8 bg-red-50 border-2 border-red-200 rounded-3xl p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-red-600" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-red-800">Connection Error</h3>
              <p className="text-red-700">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Stats Grid */}
             <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
         <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-6">
           <div className="flex items-center justify-between">
             <div>
               <p className="text-sm font-medium text-gray-600">Total QR Codes</p>
               <p className="text-3xl font-bold text-gray-900">{stats.qrCodesGenerated}</p>
             </div>
             <div className="w-12 h-12 bg-blue-100 rounded-2xl flex items-center justify-center">
               <QrCode className="w-6 h-6 text-blue-600" />
             </div>
           </div>
         </div>

         <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-6">
           <div className="flex items-center justify-between">
             <div>
               <p className="text-sm font-medium text-gray-600">Total Scans</p>
               <p className="text-3xl font-bold text-gray-900">{stats.qrCodesScanned}</p>
             </div>
             <div className="w-12 h-12 bg-green-100 rounded-2xl flex items-center justify-center">
               <Camera className="w-6 h-6 text-green-600" />
             </div>
           </div>
         </div>

         <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-6">
           <div className="flex items-center justify-between">
             <div>
               <p className="text-sm font-medium text-gray-600">Threats Detected</p>
               <p className="text-3xl font-bold text-gray-900">{stats.threatsDetected}</p>
             </div>
             <div className="w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center">
               <AlertTriangle className="w-6 h-6 text-red-600" />
             </div>
           </div>
         </div>

         <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-6">
           <div className="flex items-center justify-between">
             <div>
               <p className="text-sm font-medium text-gray-600">Security Score</p>
               <p className="text-3xl font-bold text-gray-900">{Math.max(0, 100 - stats.recentThreats * 10)}%</p>
             </div>
             <div className="w-12 h-12 bg-purple-100 rounded-2xl flex items-center justify-center">
               <Shield className="w-6 h-6 text-purple-600" />
             </div>
           </div>
         </div>
       </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-8 mb-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-6 text-center">Quick Actions</h2>
        <div className="grid md:grid-cols-3 gap-6">
          <Link
            href="/generate"
            className="group bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-2xl p-6 hover:border-blue-300 hover:shadow-lg transition-all duration-200"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform duration-200">
                <QrCode className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Generate QR Code</h3>
                <p className="text-gray-600">Create new encrypted QR codes</p>
              </div>
            </div>
          </Link>

          <Link
            href="/scan"
            className="group bg-gradient-to-r from-green-50 to-emerald-50 border-2 border-green-200 rounded-2xl p-6 hover:border-green-300 hover:shadow-lg transition-all duration-200"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-r from-green-600 to-emerald-600 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform duration-200">
                <Camera className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Scan QR Code</h3>
                <p className="text-gray-600">Decrypt and analyze QR codes</p>
              </div>
            </div>
          </Link>

          <Link
            href="/admin"
            className="group bg-gradient-to-r from-purple-50 to-pink-50 border-2 border-purple-200 rounded-2xl p-6 hover:border-purple-300 hover:shadow-lg transition-all duration-200"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-r from-purple-600 to-pink-600 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform duration-200">
                <Settings className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Admin Dashboard</h3>
                <p className="text-gray-600">System overview and user management</p>
              </div>
            </div>
          </Link>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-8 mb-12">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">Recent Activity</h2>
        <div className="space-y-4">
          {recentQRs.length > 0 ? (
            recentQRs.map((qr, index) => (
              <div key={index} className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl hover:bg-gray-100 transition-colors duration-200">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-blue-100">
                  <QrCode className="w-5 h-5 text-blue-600" />
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-900">
                    {qr.original_data?.substring(0, 30) || 'QR Code'}...
                  </p>
                  <p className="text-sm text-gray-500">
                    {qr.encryption_algorithm} • {qr.error_correction_level}
                  </p>
                </div>
                <div className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                  Generated
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-8 text-gray-500">
              <QrCode className="w-12 h-12 mx-auto mb-2 text-gray-300" />
              <p>No QR codes generated yet</p>
            </div>
          )}
          
          {recentScans.length > 0 ? (
            recentScans.map((scan, index) => (
              <div key={index} className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl hover:bg-gray-100 transition-colors duration-200">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-green-100">
                  <Camera className="w-5 h-5 text-green-600" />
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-900">
                    {scan.decrypted_data?.substring(0, 30) || 'Scanned Content'}...
                  </p>
                  <p className="text-sm text-gray-500">
                    {formatDate(scan.scanned_at)}
                  </p>
                </div>
                <div className="px-3 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                  Scanned
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-8 text-gray-500">
              <Camera className="w-12 h-12 mx-auto mb-2 text-gray-300" />
              <p>No QR codes scanned yet</p>
            </div>
          )}
          
          {recentThreats.length > 0 ? (
            recentThreats.map((threat, index) => (
              <div key={index} className="flex items-center gap-4 p-4 bg-gray-50 rounded-2xl hover:bg-gray-100 transition-colors duration-200">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-red-100">
                  <AlertTriangle className="w-5 h-5 text-red-600" />
                </div>
                <div className="flex-1">
                  <p className="font-medium text-gray-900">
                    {threat.threat_type?.replace('_', ' ').toUpperCase() || 'Threat Detected'}
                  </p>
                  <p className="text-sm text-gray-500">
                    {threat.description?.substring(0, 50) || 'Security threat detected'}...
                  </p>
                </div>
                <div className="px-3 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">
                  Threat
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-8 text-gray-500">
              <Shield className="w-12 h-12 mx-auto mb-2 text-gray-300" />
              <p>No threats detected</p>
            </div>
          )}
        </div>
      </div>

      {/* Security Insights */}
      <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 p-8">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">Security Insights</h2>
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-gradient-to-r from-orange-50 to-red-50 border-2 border-orange-200 rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-orange-600" />
              </div>
              <h3 className="text-lg font-semibold text-orange-800">Recent Threats</h3>
            </div>
            <p className="text-orange-700 text-sm">
              {stats.threatsDetected > 0 
                ? `${stats.threatsDetected} potential threats detected in the last 30 days. Stay vigilant!`
                : 'No threats detected recently. Your security is strong!'
              }
            </p>
          </div>

          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                <Shield className="w-5 h-5 text-blue-600" />
              </div>
              <h3 className="text-lg font-semibold text-blue-800">Security Tips</h3>
            </div>
            <ul className="text-blue-700 text-sm space-y-1">
              <li>• Always verify URLs before scanning</li>
              <li>• Use strong encryption for sensitive data</li>
              <li>• Regularly review your scan history</li>
            </ul>
          </div>
        </div>
      </div>

      
    </div>
  )
}
