# E-mails da conta: assuntos

Supabase > Authentication > Emails > Templates. O corpo de cada e-mail é o arquivo `.html` inteiro
desta pasta; o assunto vai no campo Subject. O idioma vem do cadastro (`idioma`, em `src/routes/auth.tsx`);
sem ele, como nas contas antigas e nas do Google, o e-mail sai em português.

## Confirm signup (`confirmar-conta.html`)

```
{{ $idioma := printf "%v" .Data.idioma }}{{ if eq $idioma "en" }}Confirm your Goating account ⚽{{ else if eq $idioma "es" }}Confirma tu cuenta de Goating ⚽{{ else }}Confirme sua conta no Goating ⚽{{ end }}
```

## Reset password (`recuperar-senha.html`)

```
{{ $idioma := printf "%v" .Data.idioma }}{{ if eq $idioma "en" }}Your new Goating password{{ else if eq $idioma "es" }}Tu nueva contraseña de Goating{{ else }}Sua nova senha do Goating{{ end }}
```

## Change email address (`trocar-email.html`)

```
{{ $idioma := printf "%v" .Data.idioma }}{{ if eq $idioma "en" }}Confirm your new Goating email{{ else if eq $idioma "es" }}Confirma tu nuevo e-mail en Goating{{ else }}Confirme seu novo e-mail no Goating{{ end }}
```
