package main

import (
	"fmt"
	"strings"

	"sergen-app/internal/store"
)

type DuplicateOptions struct {
	SourceID     int64  `json:"sourceId"`
	Name         string `json:"name"`
	Code         string `json:"code"`
	Date         string `json:"date"`
	Location     string `json:"location"`
	Templates    bool   `json:"templates"`    // salin desain & posisi teks
	Email        bool   `json:"email"`        // salin template email
	Participants bool   `json:"participants"` // salin daftar peserta (tanpa nomor/kode/status)
}

type DuplicateResult struct {
	Event        store.Event `json:"event"`
	Categories   int         `json:"categories"`
	Templates    int         `json:"templates"`
	Participants int         `json:"participants"`
}

// DuplicateEvent membuat event baru dari event lain: kategori, format nomor, (opsional) desain,
// template email, dan peserta. Penomoran selalu mulai lagi dari 1.
func (a *App) DuplicateEvent(o DuplicateOptions) (res DuplicateResult, err error) {
	src, err := a.db.GetEvent(o.SourceID)
	if err != nil {
		return res, err
	}
	if strings.TrimSpace(o.Name) == "" {
		return res, fmt.Errorf("nama event wajib diisi")
	}
	ev, err := a.db.SaveEvent(store.Event{Name: strings.TrimSpace(o.Name), Code: strings.TrimSpace(o.Code),
		Date: strings.TrimSpace(o.Date), Location: strings.TrimSpace(o.Location), NumberFormat: src.NumberFormat, NextSeq: 1})
	if err != nil {
		return res, err
	}
	// gagal di tengah jalan: hapus event setengah jadi
	defer func() {
		if err != nil {
			a.db.DeleteEvent(ev.ID)
		}
	}()

	cats, err := a.db.ListCategories(src.ID)
	if err != nil {
		return res, err
	}
	catMap := map[int64]int64{0: 0}
	for _, c := range cats {
		id, err := a.db.EnsureCategory(ev.ID, c.Name)
		if err != nil {
			return res, err
		}
		catMap[c.ID] = id
	}
	// kategori bawaan "Peserta" dibuat otomatis; buang jika sumber tidak memakainya
	if newCats, _ := a.db.ListCategories(ev.ID); len(newCats) > len(cats) {
		for _, c := range newCats {
			used := false
			for _, id := range catMap {
				used = used || id == c.ID
			}
			if !used {
				a.db.DeleteCategory(c.ID)
			}
		}
	}
	res.Categories = len(cats)

	if o.Templates {
		tpls, err := a.db.ListTemplates(src.ID)
		if err != nil {
			return res, err
		}
		for _, t := range tpls {
			t.ID, t.EventID, t.CategoryID = 0, ev.ID, catMap[t.CategoryID]
			if _, err := a.db.SaveTemplate(t); err != nil {
				return res, err
			}
			res.Templates++
		}
	}

	if o.Email {
		s, b := a.db.EmailTemplate(src.ID)
		if err := a.db.SetEmailTemplate(ev.ID, s, b); err != nil {
			return res, err
		}
	}

	if o.Participants {
		ps, err := a.db.ListParticipants(src.ID, 0)
		if err != nil {
			return res, err
		}
		out := make([]store.Participant, 0, len(ps))
		for _, p := range ps {
			out = append(out, store.Participant{EventID: ev.ID, CategoryID: catMap[p.CategoryID],
				Name: p.Name, Email: p.Email, Extra: p.Extra})
		}
		if len(out) > 0 {
			if err := a.db.InsertParticipants(out); err != nil {
				return res, err
			}
		}
		res.Participants = len(out)
	}

	res.Event, err = a.db.GetEvent(ev.ID)
	return res, err
}
