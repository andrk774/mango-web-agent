extends Node2D

var ends_at := 0
var rounds := 0
var pause := false
var clock := Label.new()

func _ready():
    clock.position = Vector2(0, 238)
    clock.size = Vector2(460, 56)
    clock.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    clock.add_theme_color_override("font_color", Color("#222548"))
    clock.add_theme_font_size_override("font_size", 24)
    add_child(clock)
    var idx := 0
    for label in ["Фокус 25 мин", "Отдых 5 мин", "Стоп"]:
        var button := Button.new()
        button.position = Vector2(23+idx*142, 320)
        button.size = Vector2(130, 45)
        button.text = label
        button.pressed.connect(begin.bind([1500,300,0][idx]))
        add_child(button)
        idx += 1

func begin(seconds:int):
    pause = seconds == 300
    ends_at = Time.get_ticks_msec()+seconds*1000 if seconds else 0

func _process(_delta):
    var left := maxf(0.0, (ends_at-Time.get_ticks_msec())/1000.0)
    if left == 0 and ends_at != 0:
        if not pause:
            rounds += 1
        ends_at = 0
    var secs := ceili(left) if ends_at else 1500
    clock.text = "Манго   %02d:%02d   ·   %d" % [floori(secs / 60.0), secs % 60, rounds]
    queue_redraw()

func _draw():
    var t := Time.get_ticks_msec()/1000.0
    var p := Vector2(230,147+sin(t*2.0)*5)
    var mint := Color("#49cdb6")
    var ink := Color("#222548")
    draw_line(p+Vector2(-49,40), p+Vector2(-91,15+sin(t*3)*12),Color("#309b90"),18,true)
    for sign_x in [-1,1]:
        var ear := p+Vector2(42*sign_x,-44)
        draw_colored_polygon(PackedVector2Array([ear+Vector2(18*sign_x,-45),ear+Vector2(-32*sign_x,0),ear+Vector2(24*sign_x,42)]),mint)
    draw_circle(p,72,mint)
    draw_circle(p+Vector2(0,37),25,Color("#b8f5dc"))
    for sign_x in [-1,1]:
        var eye := p+Vector2(27*sign_x,-14)
        if fmod(t,4.0)<0.2:
            draw_line(eye-Vector2(6,0),eye+Vector2(6,0),ink,3)
        else:
            draw_circle(eye,7,ink)
        draw_circle(eye+Vector2(14*sign_x,13),6,Color("#ffa6a2"))
        draw_arc(p+Vector2(6*sign_x,-4),6,0,PI,15,ink,3,true)
