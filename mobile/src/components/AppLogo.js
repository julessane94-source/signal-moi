import React, { useEffect, useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import { COLORS, resolveMediaUrl } from '../config/env'
import { getSiteConfig } from '../services/api'

const localLogo = require('../../assets/logo.png')
let siteLogoRequest = null
let cachedLogoUrl = null

export default function AppLogo({ size = 44 }) {
  const [logoUrl, setLogoUrl] = useState(cachedLogoUrl)

  useEffect(() => {
    let mounted = true
    if (!siteLogoRequest) {
      siteLogoRequest = getSiteConfig()
        .then((config) => {
          cachedLogoUrl = config?.logoUrl ? resolveMediaUrl(config.logoUrl) : null
          return cachedLogoUrl
        })
        .catch(() => null)
    }
    siteLogoRequest.then((url) => {
      if (mounted && url) setLogoUrl(url)
    })
    return () => {
      mounted = false
    }
  }, [])

  return (
    <Image
      source={logoUrl ? { uri: logoUrl } : localLogo}
      style={[styles.image, { width: size, height: size, borderRadius: size / 4 }]}
      resizeMode="contain"
    />
  )
}

const styles = StyleSheet.create({
  image: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d8e6e2',
    shadowColor: '#10201d',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 7,
    elevation: 3
  },
  fallback: {
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  text: {
    color: '#fff',
    fontWeight: '900'
  }
})
