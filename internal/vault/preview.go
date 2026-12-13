package vault

// DesktopPreviews is intentionally separate from List, the Agent protocol,
// incoming proposals, and the on-disk Item format.
func (s *Store) DesktopPreviews() map[string]string {
	if !s.Open() {
		return nil
	}
	previews := make(map[string]string)
	for _, item := range s.db.Items {
		if item.Archived || item.Kind != "api" || len(item.Fields) != 1 || item.Fields[0].Name != "API_KEY" {
			continue
		}
		if hint := keyPreview(item.Fields[0].Value); hint != "" {
			previews[item.ID] = hint
		}
	}
	return previews
}

func keyPreview(value string) string {
	// Keep at least eight characters hidden. Exclude pasted multiline
	// credentials and never slice through a UTF-8 character.
	if len(value) < 16 {
		return ""
	}
	for i := 0; i < len(value); i++ {
		if value[i] < '!' || value[i] > '~' {
			return ""
		}
	}
	return value[:4] + "••••" + value[len(value)-4:]
}
