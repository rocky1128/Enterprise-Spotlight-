import Image from 'next/image';
import Link from 'next/link';
import { formatPrice, menuData } from '../lib/menu-data';
import StoreStatusBar from './StoreStatusBar';

const heroItem = menuData.mainPackages.find((item) => item.name === 'Regular fish') || menuData.mainPackages[1];

const valueProps = [
  {
    title: 'Ready in 10-18 mins',
    subtitle: 'Hot and fresh every time',
    icon: (
      <svg className="h-8 w-8 text-brand-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.9} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2.25" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
  },
  {
    title: 'Pickup & Delivery',
    subtitle: 'Order your way',
    icon: (
      <svg className="h-8 w-8 text-brand-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.9} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25h6m-9.75-3h13.5m-15-3h16.5m-12 9a1.5 1.5 0 100-3 1.5 1.5 0 000 3zm9 0a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" />
      </svg>
    ),
  },
  {
    title: 'Locally loved',
    subtitle: 'Trusted in Accra',
    icon: (
      <svg className="h-8 w-8 text-brand-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.9} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321 1.01l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61L12 17.77l-4.998 3.05a.562.562 0 01-.84-.61l1.285-5.385a.563.563 0 00-.182-.557L3.06 10.407a.562.562 0 01.321-1.01l5.518-.442a.563.563 0 00.475-.345l2.125-5.111z" />
      </svg>
    ),
  },
];

export default function HomeLanding() {
  return (
    <div className="bg-[#faf9f7]">
      <StoreStatusBar />
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <section className="overflow-hidden rounded-[28px] bg-[#faf9f7] shadow-[0_24px_90px_rgba(17,24,39,0.12)] ring-1 ring-black/[0.04] sm:rounded-[36px]">
          <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_45%]">
            <div className="min-w-0 px-5 py-7 sm:px-8 sm:py-10 lg:px-10 lg:py-12">
              <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full border border-ink-200/80 bg-[#f4f0eb] px-3 py-2 text-center text-xs font-medium text-ink-700 sm:justify-start sm:gap-3 sm:text-left sm:text-sm">
                <span className="relative h-8 w-8 overflow-hidden rounded-full bg-white ring-1 ring-black/[0.05]">
                  <Image
                    src="/images/komis.png"
                    alt="Komis Kenkey logo"
                    fill
                    sizes="32px"
                    className="object-contain"
                    priority
                  />
                </span>
                <span>Fresh kenkey, grilled proteins, and sauces</span>
              </div>

              <h1 className="mt-7 max-w-xl text-[2.65rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-[#1a1a2e] sm:text-[3.6rem] sm:leading-[0.98] lg:text-[4rem]">
                Order your
                <span className="block font-medium text-[#1a1a2e]">favourite kenkey</span>
              </h1>

              <p className="mt-4 max-w-lg text-sm leading-6 text-[#6b7280] sm:text-[15px] sm:leading-7">
                Order in minutes and enjoy your kenkey fresh and hot.
              </p>

              <p className="mt-5 text-sm font-medium text-[#1f2937] sm:text-[15px]">
                Starting from <span className="font-semibold text-[#1a1a2e]">{formatPrice(39)}</span>
                <span className="mx-2.5 text-[#9ca3af] sm:mx-3">&middot;</span>
                <span className="text-[#6b7280]">Pickup &amp; Delivery</span>
              </p>

              <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
                <Link href="/menu" className="btn-green w-full !rounded-full !bg-[#D93025] !px-6 !py-3 sm:w-auto">
                  View menu
                </Link>
                <Link
                  href="/track"
                  className="self-center text-sm font-semibold text-[#1a1a2e] underline-offset-4 transition-colors hover:text-[#D93025] hover:underline sm:ml-1 sm:self-auto"
                >
                  Track order
                </Link>
              </div>
            </div>

            <div className="px-4 pb-4 sm:px-6 sm:pb-6 lg:px-0 lg:pb-0">
              <div className="relative flex min-h-[320px] items-start justify-center overflow-hidden rounded-[26px] bg-[#12121a] px-5 pb-5 pt-8 sm:min-h-[340px] sm:px-6 sm:pt-8 lg:min-h-[560px] lg:items-center lg:rounded-l-[160px] lg:rounded-r-[0] lg:px-10 lg:pb-8 lg:pt-8">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,0.06),transparent_34%),radial-gradient(circle_at_78%_18%,rgba(217,48,37,0.2),transparent_28%)]" />

                <div className="relative mt-5 h-[190px] w-[190px] rounded-full border-[6px] border-white bg-white shadow-[0_28px_70px_rgba(0,0,0,0.38)] sm:mt-4 sm:h-[280px] sm:w-[280px] lg:mt-0 lg:h-[340px] lg:w-[340px]">
                  <Image
                    src={heroItem.image}
                    alt={heroItem.name}
                    fill
                    sizes="(max-width: 640px) 190px, (max-width: 1024px) 280px, 340px"
                    className="rounded-full object-cover"
                    priority
                  />
                </div>

                <div className="absolute bottom-4 left-4 right-4 rounded-2xl bg-white p-4 text-[#1a1a2e] shadow-[0_18px_40px_rgba(0,0,0,0.22)] sm:right-6 sm:top-6 sm:left-auto sm:bottom-auto sm:w-[210px] lg:right-10 lg:top-10">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{heroItem.name}</p>
                      <p className="mt-1 text-xs text-[#6b7280]">Fresh pick</p>
                    </div>
                    <div className="flex items-center gap-1 rounded-full bg-[#fff3f2] px-2.5 py-1 text-xs font-semibold text-[#1a1a2e]">
                      <svg className="h-3.5 w-3.5 text-[#D93025]" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.176 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81H7.03a1 1 0 00.951-.69l1.07-3.292z" />
                      </svg>
                      4.7
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1a1a2e] px-3 py-1.5 text-xs font-semibold text-white">
                      <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6l4 2.25" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      10-18 mins
                    </span>
                    <span className="text-sm font-bold text-[#D93025]">{formatPrice(heroItem.price)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-8">
          <div className="flex flex-col divide-y divide-ink-200 md:flex-row md:divide-x md:divide-y-0">
            {valueProps.map((item) => (
              <div key={item.title} className="flex flex-1 items-start gap-4 py-4 md:px-5 md:py-0 first:md:pl-0 last:md:pr-0">
                <div className="shrink-0">{item.icon}</div>
                <div>
                  <p className="text-sm font-semibold text-[#1a1a2e]">{item.title}</p>
                  <p className="mt-1 text-xs text-[#6b7280]">{item.subtitle}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
