# Bash loads this for the upstream renderer. Apply final styling in the same
# IPC as the upstream update so text and geometry never flash back to defaults.
quota_item_style() {
    if [[ "$item" == showy_quota_bracket ]]; then
        rewritten+=(background.drawing=off)
        return 0
    fi
    [[ "$item" == showy_quota.* && "$item" != showy_quota.trigger ]] || return 0
    local click='open -b com.openai.codex' glyph=''
    case "$item" in
        showy_quota.claude.*) click='open https://claude.ai/settings/usage' ;;
    esac
    rewritten+=(position=center background.border_width=0 "click_script=$click")
    case "$item" in
        showy_quota.codex.label|showy_quota.claude.label)
            rewritten+=(label.font=SF\ Pro:Regular:10.0 label.width=104 label.padding_left=0 label.padding_right=0 padding_left=0 "padding_right=${SHOWY_QUOTA_CENTER_PADDING_RIGHT:-3}" y_offset=5) ;;
        showy_quota.codex.icon|showy_quota.claude.icon)
            if [[ "$item" == showy_quota.codex.icon ]]; then
                glyph="${SHOWY_QUOTA_CHATGPT_ICON:-}"
            else
                glyph="${SHOWY_QUOTA_CLAUDE_ICON:-}"
            fi
            rewritten+=("padding_left=${SHOWY_QUOTA_CENTER_PADDING_LEFT:-3}")
            [[ -z "$glyph" ]] || rewritten+=(icon="$glyph")
            if [[ -n "${SHOWY_QUOTA_SKETCHYBAR_ICON_BG_COLOR:-}" && -n "${SHOWY_QUOTA_SKETCHYBAR_ICON_FG_COLOR:-}" ]]; then
                rewritten+=(align=left icon.color="$SHOWY_QUOTA_SKETCHYBAR_ICON_FG_COLOR" icon.align=center icon.background.drawing=on icon.background.color="$SHOWY_QUOTA_SKETCHYBAR_ICON_BG_COLOR" icon.background.height=24 icon.background.y_offset=-1 icon.y_offset=-1 icon.background.corner_radius=5 icon.background.padding_left=0 icon.background.padding_right=0)
            fi ;;
    esac
}
sketchybar() {
    local arg item='' next_item=0 primary_label='' provider=''
    local -a rewritten=()
    for arg in "$@"; do
        if [[ "$arg" == --* ]]; then
            quota_item_style
            item=''
            next_item=0
            [[ "$arg" != --set ]] || next_item=1
        elif (( next_item )); then
            item="$arg"
            next_item=0
        elif [[ ( "$item" == showy_quota.codex.label || "$item" == showy_quota.claude.label ) && "$arg" == label=* ]]; then
            provider="${item#showy_quota.}"
            provider="${provider%.label}"
            primary_label="$(node "${SHOWY_QUOTA_LABEL_SCRIPT:?}" --primary-label "$provider" 2>/dev/null)" || primary_label=''
            [[ -z "$primary_label" ]] || arg="label=$primary_label"
        fi
        rewritten+=("$arg")
    done
    quota_item_style
    command sketchybar "${rewritten[@]}"
}
