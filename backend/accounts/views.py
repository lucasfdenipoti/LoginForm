from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from django.contrib.auth import get_user_model

User = get_user_model()


class RegisterView(APIView):
    def post(self, request):
        email = request.data.get("email")
        password = request.data.get("password")
        full_name = request.data.get("full_name", "")

        if not email or not password:
            return Response(
                {"detail": "Email and Password are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # evita cadastro duplicado
        if User.objects.filter(email=email).exists():
            return Response(
                {"detail": "User already exists."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # cria usuário com email como credencial principal
        user = User.objects.create_user(
            email=email,
            username=email,  # username é obrigatório no AbstractUser, mas não será usado
            password=password,
            full_name=full_name,
        )

        return Response(
            {"detail": "User created successfully"},
            status=status.HTTP_201_CREATED,
        )


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user

        return Response(
            {
                "id": user.id,
                "email": user.email,
                "full_name": user.full_name,
            }
        )
