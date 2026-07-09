"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { useFormStore } from "@/store/form-store"
import { Button } from "@/components/ui/button"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Label } from "@/components/ui/label"
import { Form, FormControl, FormField, FormItem, FormMessage } from "@/components/ui/form"
import { useRouter } from "next/navigation"
import { ArrowRight, Check } from "lucide-react"

const hairColorSchema = z.object({
  hairColor: z.string().min(1, "Please select your hair color"),
})

export function HairColorStep() {
  const { formData, updateFormData, slug, getNextStep } = useFormStore()
  const router = useRouter()

  const form = useForm<z.infer<typeof hairColorSchema>>({
    resolver: zodResolver(hairColorSchema),
    defaultValues: {
      hairColor: formData.hairColor,
    },
  })

  const handleHairColorChange = (value: string) => {
    updateFormData({ hairColor: value })
    form.setValue("hairColor", value)
  }

  const onSubmit = (data: z.infer<typeof hairColorSchema>) => {
    updateFormData(data)
    const next = getNextStep("hair-color")
    if (next) router.push(`/generate/one-time/${slug}?step=${next}`)
  }

  const hairColors = [
    { value: "brown", label: "Brown", color: "#8B4513" },
    { value: "black", label: "Black", color: "#000000" },
    { value: "blonde", label: "Blonde", color: "#FAD5A5" },
    { value: "gray", label: "Gray", color: "#808080" },
    { value: "auburn", label: "Auburn", color: "#A52A2A" },
    { value: "red", label: "Red", color: "#FF4500" },
    { value: "white", label: "White", color: "#FFFFFF" },
    { value: "other", label: "Other", color: "linear-gradient(45deg, #ff0000, #00ff00, #0000ff)" },
  ]

  return (
    <div className="space-y-8 pb-28">
      <div className="text-center space-y-4">
        <h2 className="text-2xl sm:text-3xl font-bold">What&apos;s your hair color?</h2>
        <p className="text-gray-600">
          Select your current hair color. Pick the closest option if it&apos;s not
          an exact match.
        </p>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
          <FormField
            control={form.control}
            name="hairColor"
            render={() => (
              <FormItem>
                <FormControl>
                  <RadioGroup
                    onValueChange={handleHairColorChange}
                    value={formData.hairColor}
                    className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 max-w-6xl mx-auto"
                  >
                    {hairColors.map((color) => {
                      const selected = formData.hairColor === color.value
                      return (
                        <div key={color.value}>
                          <RadioGroupItem value={color.value} id={color.value} className="peer sr-only" />
                          <Label
                            htmlFor={color.value}
                            className={`flex items-center gap-2.5 p-4 border-2 rounded-xl cursor-pointer transition-all duration-200 hover:border-gray-300 ${
                              selected
                                ? "border-blue-500 bg-blue-50 shadow-sm"
                                : "border-gray-200"
                            }`}
                          >
                            <div
                              className="w-6 h-6 shrink-0 rounded-full border border-gray-300"
                              style={{
                                background: color.color,
                                border: color.value === "white" ? "2px solid #ccc" : undefined,
                              }}
                            />
                            <span className="font-semibold truncate">{color.label}</span>
                            <div
                              className={`ml-auto shrink-0 w-5 h-5 border-2 rounded-full flex items-center justify-center transition-colors ${
                                selected
                                  ? "border-blue-500 bg-blue-500 text-white"
                                  : "border-gray-300"
                              }`}
                            >
                              {selected && <Check className="w-3 h-3" strokeWidth={3} />}
                            </div>
                          </Label>
                        </div>
                      )
                    })}
                  </RadioGroup>
                </FormControl>
                <FormMessage className="text-red-500 font-semibold mx-auto text-center py-4 text-lg" />
              </FormItem>
            )}
          />

          <Button
            type="submit"
            className="w-[90%] sm:w-full max-w-sm py-6 fixed bottom-4 -translate-x-1/2 left-1/2 mx-auto bg-blue-500 hover:bg-blue-600 text-white rounded-sm text-lg font-medium shadow-sm cursor-pointer"
          >
            Continue
            <ArrowRight className="size-5" />
          </Button>
        </form>
      </Form>
    </div>
  )
}
