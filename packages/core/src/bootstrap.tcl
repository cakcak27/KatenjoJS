# KatenjoJS Tcl-side runtime.
#
# Protocol (line-based, payload base64(UTF-8) so newlines/unicode never break framing):
#   JS  -> Tcl : C <id> <b64 script>\n          evaluate script
#   Tcl -> JS  : R <id> ok <b64 result>\n       success
#                R <id> err <b64 message>\n     error
#                E <b64 event-name> <b64 data>\n  event (Tcl initiated)
#                READY <tk-version>\n             bootstrap done

# Tk 9 is the target; 8.6 accepted only so JS can report a clear version error.
package require Tk 8.6-
wm withdraw .

namespace eval katenjo {}

fconfigure stdin  -translation lf -encoding ascii -buffering line -blocking 0
fconfigure stdout -translation lf -encoding ascii -buffering line

proc katenjo::b64enc {s} {
    binary encode base64 [encoding convertto utf-8 $s]
}
proc katenjo::b64dec {s} {
    encoding convertfrom utf-8 [binary decode base64 $s]
}

# Called from Tcl code (bindings, wm protocol) to push events to JS.
proc katenjo::emit {name {data ""}} {
    puts stdout "E [katenjo::b64enc $name] [katenjo::b64enc $data]"
}

proc katenjo::handle {line} {
    set parts [split $line " "]
    if {[lindex $parts 0] ne "C" || [llength $parts] != 3} {
        katenjo::emit "runtime:protocol-error" $line
        return
    }
    lassign $parts _ id payload
    if {[catch {katenjo::b64dec $payload} script]} {
        puts stdout "R $id err [katenjo::b64enc "bad payload: $script"]"
        return
    }
    # Evaluate at global level so widgets/vars are global.
    if {[catch {uplevel #0 $script} result]} {
        puts stdout "R $id err [katenjo::b64enc $result]"
    } else {
        puts stdout "R $id ok [katenjo::b64enc $result]"
    }
}

proc katenjo::onStdin {} {
    if {[eof stdin]} {
        # Parent (Node) died or closed pipe: never leave orphan windows.
        exit 0
    }
    while {[gets stdin line] >= 0} {
        if {$line ne ""} { katenjo::handle $line }
    }
}

fileevent stdin readable katenjo::onStdin
puts stdout "READY [package present Tk]"
