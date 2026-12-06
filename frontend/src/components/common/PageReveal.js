import { useEffect } from 'react'
import { useRouter } from 'next/router'

export default function PageReveal() {
  const router = useRouter()

  useEffect(() => {
    const root = document.querySelector('.site-page-shell')
    if (!root) return undefined

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const selector = [
      'main > section',
      'main > div > section',
      'main > div > div > section',
      '[data-reveal]',
      '.card-stagger > *',
      '.vert-interface section',
      '.vert-interface article',
      '.vert-interface form',
      '.campaigns-page article',
      '.advocacy-page article'
    ].join(', ')

    const targets = [...root.querySelectorAll(selector)]
      .filter((element) => !element.closest('[data-no-reveal]'))
    const firstContent = root.querySelector('main > section, main > div > section, main > div > div > section')

    if (reduceMotion) {
      targets.forEach((element) => element.classList.add('is-visible'))
      return undefined
    }

    targets.forEach((element, index) => {
      element.classList.add('content-reveal')
      // Keep the first screen visible immediately; reveal only content below it.
      if (element === firstContent) element.classList.add('is-visible')
      const siblings = element.parentElement?.classList.contains('card-stagger')
        ? [...element.parentElement.children]
        : null
      const revealIndex = siblings ? siblings.indexOf(element) : index
      element.style.setProperty('--reveal-delay', `${Math.min(revealIndex * (siblings ? 110 : 70), siblings ? 440 : 280)}ms`)
    })

    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((target) => target.classList.add('is-visible'))
      return undefined
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        entry.target.classList.toggle('is-visible', entry.isIntersecting)
      })
    }, {
      threshold: 0.12,
      rootMargin: '0px 0px -10% 0px'
    })

    targets.forEach((target) => observer.observe(target))

    return () => observer.disconnect()
  }, [router.pathname])

  return null
}
