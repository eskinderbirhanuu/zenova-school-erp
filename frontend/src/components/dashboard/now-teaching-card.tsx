"use client"

import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { FadeInUp } from "@/components/3d/micro-animations"
import { GraduationCap, Clock, Users, MapPin } from "lucide-react"
import { pick, useLang } from "@/lib/i18n"

const COPY = {
  en: {
    inProgress: "In Progress",
    next: "Next",
    upcoming: "Upcoming",
    room: "Room {room}",
    noClassNow: "No class right now",
    nextSoon: "Next class starts soon",
    doneForDay: "Done for the day",
    allCompleted: "All classes are completed",
  },
  am: {
    inProgress: "በሂደት ላይ",
    next: "ቀጣይ",
    upcoming: "መጪ",
    room: "ክፍል {room}",
    noClassNow: "አሁን ክፍል የለም",
    nextSoon: "ቀጣዩ ክፍል በቅርቡ ይጀምራል",
    doneForDay: "የዛሬ ትምህርት ተጠናቀቀ",
    allCompleted: "ሁሉም ክፍሎች ተጠናቅቀዋል",
  },
  om: {
    inProgress: "Adeemsa irra",
    next: "Itti Aanu",
    upcoming: "Dhufaa",
    room: "Kutaa {room}",
    noClassNow: "Amma kutaan hin jiru",
    nextSoon: "Kutaan itti aanu dhiyootti eegala",
    doneForDay: "Kanaaf guyyaan xumurameera",
    allCompleted: "Kutoonni hundi xumuramaniiru",
  },
  ti: {
    inProgress: "ኣብ ሂደት",
    next: "ቀጻሊ",
    upcoming: "ዝመጽእ",
    room: "ክፍሊ {room}",
    noClassNow: "ሕጂ ክፍሊ የለን",
    nextSoon: "ቀጻሊ ክፍሊ ቀልጢፉ ክጅምር እዩ",
    doneForDay: "ናይ ሎሚ ተወዲኡ",
    allCompleted: "ኩሎም ክፍልታት ተወዲኦም",
  },
}

interface ClassInfo {
  subject: string
  grade: string
  section: string
  room: string
  time: string
}

interface NowTeachingCardProps {
  currentClass: ClassInfo | null
  nextClass: ClassInfo | null
  delay?: number
}

function ClassDetails({ cls, icon: Icon }: { cls: ClassInfo; icon: typeof GraduationCap }) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-lg font-semibold">
        <Icon className="h-5 w-5" />
        {cls.subject}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /> {cls.grade} {cls.section}</span>
        <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {t.room.replace("{room}", cls.room)}</span>
        <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {cls.time}</span>
      </div>
    </div>
  )
}

export default function NowTeachingCard({
  currentClass,
  nextClass,
  delay = 0.3,
}: NowTeachingCardProps) {
  const [lang] = useLang()
  const t = pick(COPY, lang)
  return (
    <FadeInUp delay={delay}>
      <Card shadow="colored" className="bg-gradient-to-br from-primary/5 via-primary/10 to-primary/5 border-primary/20">
        <CardContent className="p-6">
          {currentClass ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <ClassDetails cls={currentClass} icon={GraduationCap} />
                <Badge className="bg-emerald-500 text-white">{t.inProgress}</Badge>
              </div>
              {nextClass && (
                <div className="border-t pt-4 mt-2">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">{t.next}</p>
                  <div className="flex items-center justify-between">
                    <ClassDetails cls={nextClass} icon={Clock} />
                    <Badge variant="outline">{t.upcoming}</Badge>
                  </div>
                </div>
              )}
            </div>
          ) : nextClass ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Clock className="h-6 w-6 text-muted-foreground" />
                <div>
                  <p className="text-lg font-medium">{t.noClassNow}</p>
                  <p className="text-sm text-muted-foreground">{t.nextSoon}</p>
                </div>
              </div>
              <div className="border-t pt-4">
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-2">{t.upcoming}</p>
                <div className="flex items-center justify-between">
                  <ClassDetails cls={nextClass} icon={GraduationCap} />
                  <Badge variant="outline">{t.upcoming}</Badge>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <GraduationCap className="h-6 w-6 text-muted-foreground" />
              <div>
                <p className="text-lg font-medium">{t.doneForDay}</p>
                <p className="text-sm text-muted-foreground">{t.allCompleted}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </FadeInUp>
  )
}
