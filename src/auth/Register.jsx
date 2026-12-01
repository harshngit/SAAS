import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Link, useNavigate } from 'react-router-dom'
import Input from '../components/ui/Input'
import Button from '../components/ui/Button'
import AuthShowcase from '../components/auth/AuthShowcase'
import AuthFooterLinks from '../components/auth/AuthFooterLinks'
import { zodResolver } from '../utils/zodResolver'
import { registerOrganization } from '../api/auth'
import { resolveHomePath } from './roles'

const phonePattern = /^\+?[0-9][0-9\s-]{9,14}$/

const schema = z
  .object({
    organizationName: z.string().trim().min(2, 'Organization name is required'),
    phone: z.string().trim().regex(phonePattern, 'Enter a valid phone number'),
    email: z.string().trim().email('Enter a valid email'),
    adminName: z.string().trim().min(2, 'Your name is required'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
  })

export default function Register() {
  const navigate = useNavigate()
  const [serverError, setServerError] = useState('')

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) })

  const onSubmit = async (data) => {
    setServerError('')
    const result = await registerOrganization(data)
    if (!result.success) {
      if (result.fieldErrors?.phone) setError('phone', { type: 'server', message: result.fieldErrors.phone })
      else setServerError(result.error)
      return
    }
    navigate(resolveHomePath({ fullAccess: result.full_access, role: result.role, currentUser: result.user }), { replace: true })
  }

  return (
    // Same page-scroll pattern as Login/ResetPassword: the page is at least one screen tall but grows with its
    // content, so a short phone screen (or an open keyboard) scrolls instead of clipping the heading/button.
    <div className="min-h-svh bg-neutral-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto flex min-h-[calc(100svh-2rem)] max-w-7xl overflow-hidden rounded-2xl border border-neutral-200 bg-surface p-3 shadow-popover sm:min-h-[calc(100svh-3rem)] lg:min-h-[calc(100svh-4rem)]">
        <AuthShowcase
          kicker="New workspace"
          title="Set up your admin account"
          description="Create your admin login first, then complete company and business details from settings."
          quote="The setup brought our products, customers and billing into one workspace without slowing down daily operations."
          name="Arjun Mehta"
          role="Distribution Owner"
        />

        <main className="flex min-h-full w-full flex-col items-center justify-center px-4 py-8 lg:w-1/2 lg:px-10">
          <div className="flex w-full max-w-2xl flex-col justify-center">
            <div className="mb-8 flex items-center gap-2.5 lg:hidden">
              <img src="/image/sass-logo.png" alt="Beas Suite" className="h-16 w-auto object-contain" />
            </div>

            {/* <div className="mb-7 flex justify-center">
              <div className="inline-flex rounded-xl border border-neutral-200 bg-neutral-50 p-1 text-sm shadow-xs">
                <Link to="/login" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium text-neutral-500 hover:text-neutral-900">
                  <LogIn className="size-4" />
                  Login
                </Link>
                <Link to="/register" className="inline-flex items-center gap-1.5 rounded-lg bg-surface px-3 py-1.5 font-medium text-neutral-900 shadow-xs">
                  <UserPlus className="size-4" />
                  Sign Up
                </Link>
              </div>
            </div> */}

            <h1 className="text-center font-(--font-display) text-3xl font-semibold tracking-tight text-neutral-950">
              Register admin account
            </h1>
            <p className="mt-2 text-center text-base text-neutral-500">Create your Beas Suite admin login</p>
            <p className="mt-1 text-center text-xs text-neutral-400"><span className="text-red-500">*</span> Required</p>

            {/* noValidate: all checks (incl. email format) run through the zod schema below so every error shows inline,
                instead of the browser's own tooltip for some fields and inline text for others. */}
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-10 flex flex-col gap-6">
              <div className="pr-1">
                <section>
                  <div className="flex items-center gap-2">
                    <span className="flex size-6 items-center justify-center rounded-full bg-primary-600 text-sm font-semibold text-white">1</span>
                    <h2 className="text-base font-semibold text-neutral-950">Admin Registration</h2>
                  </div>
                  <div className="mt-5 grid grid-cols-1 gap-x-5 gap-y-5 sm:grid-cols-2">
                    <Input
                      label="Organization Name"
                      required
                      error={errors.organizationName?.message}
                      {...register('organizationName')}
                    />
                    <Input label="Admin Name" required error={errors.adminName?.message} {...register('adminName')} />
                    <Input label="Email Address" type="email" required autoCapitalize="none" error={errors.email?.message} {...register('email')} />
                    <Input
                      label="Password"
                      type="password"
                      required
                      placeholder="Enter your password"
                      hint="At least 8 characters."
                      error={errors.password?.message}
                      {...register('password')}
                    />
                    <Input label="Phone Number" type="tel" required placeholder="+91 98765 43210" error={errors.phone?.message} {...register('phone')} />
                  </div>
                </section>
              </div>

              {serverError && <p className="text-sm text-red-600">{serverError}</p>}

              <Button
                type="submit"
                className="w-full rounded-xl bg-linear-to-r from-primary-500 to-primary-600 py-3 text-base shadow-[0_14px_30px_-14px_rgb(0_9_42/0.8)] hover:from-primary-500 hover:to-primary-700"
                loading={isSubmitting}
              >
                Register
              </Button>
            </form>

            <p className="mt-6 text-center text-sm text-neutral-500">
              Already have an account?{' '}
              <Link to="/login" className="font-medium text-primary-600 hover:underline">
                Sign in
              </Link>
            </p>
            <AuthFooterLinks />
          </div>
        </main>
      </div>
    </div>
  )
}
