import { useEffect } from 'react'
import { useRouter } from 'next/router'

// Animations de révélation au défilement, rejouées à chaque entrée dans l'écran.
export default function PageReveal() {
  const router = useRouter()

  useEffect(() => {
    const root = document.querySelector('.site-page-shell')
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined

    const targets = [...root.querySelectorAll('main > section, main > div > section, main > div > div > section, [data-reveal], .card-stagger > *')]
      .filter((element) => !element.closest('[data-no-reveal]'))

    targets.forEach((element, index) => {
      element.classList.add('content-reveal')
      const siblings = element.parentElement?.classList.contains('card-stagger')
        ? [...element.parentElement.children]
        : null
      const revealIndex = siblings ? siblings.indexOf(element) : index
      element.style.setProperty('--reveal-delay', `${Math.min(revealIndex * (siblings ? 85 : 55), siblings ? 340 : 220)}ms`)
    })

    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((target) => target.classList.add('is-visible'))
      return undefined
    }

    let observedAtLeastOnce = false
    const observer = new IntersectionObserver((entries) => {
      observedAtLeastOnce = true
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
        } else {
          entry.target.classList.remove('is-visible')
        }
      })
    }, { threshold: 0.08, rootMargin: '0px 0px -8% 0px' })

    targets.forEach((target) => observer.observe(target))
    const failSafeTimer = window.setTimeout(() => {
      if (!observedAtLeastOnce) targets.forEach((target) => target.classList.add('is-visible'))
    }, 2200)

    return () => {
      window.clearTimeout(failSafeTimer)
      observer.disconnect()
    }
  }, [router.pathname])

  return null
}
